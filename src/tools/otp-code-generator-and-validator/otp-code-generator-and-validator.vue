<script setup lang="ts">
import { useEventListener, useTimestamp } from '@vueuse/core';
import { useThemeVars } from 'naive-ui';
import { useQRCode } from '../qr-code-generator/useQRCode';
import {
  OTP_ALGORITHMS,
  type OtpAlgorithm,
  base32toHex,
  buildKeyUri,
  generateSecret,
  generateTOTP,
  getCounterFromTime,
  isBase32Secret,
  parseKeyUri,
} from './otp.service';
import { decodeQrCodeFromBlob, decodeQrCodeFromVideo } from './qr-decoder';
import TokenDisplay from './token-display.vue';
import { useStyleStore } from '@/stores/style.store';
import InputCopyable from '@/components/InputCopyable.vue';
import { computedRefreshable } from '@/composable/computedRefreshable';

const now = useTimestamp();
const theme = useThemeVars();
const styleStore = useStyleStore();

const secret = ref(generateSecret());
const issuer = ref('IT-Tools');
const account = ref('demo-user');
const algorithm = ref<OtpAlgorithm>('SHA1');
const digits = ref<number | null>(6);
const period = ref<number | null>(30);

const timeStep = computed(() => (period.value && period.value > 0 ? period.value : 30));
const digitCount = computed(() => (digits.value && digits.value >= 6 && digits.value <= 10 ? digits.value : 6));
const interval = computed(() => (now.value / 1000) % timeStep.value);

function refreshSecret() {
  secret.value = generateSecret();
}

const importStatus = ref<{ type: 'success' | 'warning' | 'error'; message: string } | null>(null);

function applyKeyUri(uri: string) {
  if (/^otpauth-migration:\/\//i.test(uri.trim())) {
    importStatus.value = {
      type: 'error',
      message: 'Google Authenticator export QR codes (otpauth-migration://) are not supported. Use the QR code given by the service instead.',
    };
    return;
  }

  try {
    const params = parseKeyUri(uri);

    secret.value = params.secret;
    issuer.value = params.issuer ?? '';
    account.value = params.account ?? '';
    algorithm.value = params.algorithm;
    digits.value = params.digits;
    period.value = params.period;

    const name = [params.issuer, params.account].filter(Boolean).join(' / ') || 'secret';
    importStatus.value = params.type === 'hotp'
      ? { type: 'warning', message: `Imported ${name}, but it is a counter-based (HOTP) code. The codes below are time-based (TOTP).` }
      : { type: 'success', message: `Imported ${name}.` };
  }
  catch (error) {
    importStatus.value = { type: 'error', message: error instanceof Error ? error.message : String(error) };
  }
}

function applyQrContent(content: string | null) {
  if (content === null) {
    importStatus.value = { type: 'error', message: 'No QR code was found in this image.' };
    return;
  }

  const trimmed = content.trim();
  if (/^otpauth(-migration)?:\/\//i.test(trimmed)) {
    applyKeyUri(trimmed);
    return;
  }

  if (isBase32Secret(trimmed.replace(/\s+/g, ''))) {
    secret.value = trimmed.replace(/\s+/g, '').toUpperCase();
    importStatus.value = { type: 'success', message: 'Imported the secret from the QR code.' };
    return;
  }

  importStatus.value = { type: 'error', message: 'This QR code does not contain an otpauth:// URI or a base32 secret.' };
}

// Pasting a whole otpauth:// URI in the secret field imports it as well
watch(secret, (value) => {
  if (/^otpauth(-migration)?:\/\//i.test(value.trim())) {
    applyKeyUri(value);
  }
});

async function importFromImage(file: Blob) {
  try {
    applyQrContent(await decodeQrCodeFromBlob(file));
  }
  catch (error) {
    importStatus.value = { type: 'error', message: error instanceof Error ? error.message : String(error) };
  }
}

useEventListener(document, 'paste', (event: ClipboardEvent) => {
  const imageItem = Array.from(event.clipboardData?.items ?? []).find(item => item.kind === 'file' && item.type.startsWith('image/'));
  const file = imageItem?.getAsFile();

  if (file) {
    event.preventDefault();
    importFromImage(file);
  }
});

const isCameraSupported = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
const isScanning = ref(false);
const videoElement = ref<HTMLVideoElement | null>(null);
const scanCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
let cameraStream: MediaStream | null = null;
let scanTimer: ReturnType<typeof setTimeout> | null = null;

function stopScanning() {
  isScanning.value = false;
  if (scanTimer) {
    clearTimeout(scanTimer);
    scanTimer = null;
  }
  cameraStream?.getTracks().forEach(track => track.stop());
  cameraStream = null;
}

function scanFrame() {
  if (!isScanning.value || !videoElement.value || !scanCanvas) {
    return;
  }

  const content = decodeQrCodeFromVideo(videoElement.value, scanCanvas);
  if (content !== null) {
    stopScanning();
    applyQrContent(content);
    return;
  }

  scanTimer = setTimeout(scanFrame, 250);
}

async function startScanning() {
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    isScanning.value = true;
    importStatus.value = null;
    await nextTick();

    if (videoElement.value) {
      videoElement.value.srcObject = cameraStream;
      await videoElement.value.play();
    }
    scanFrame();
  }
  catch (error) {
    stopScanning();
    importStatus.value = { type: 'error', message: `Could not access the camera: ${error instanceof Error ? error.message : String(error)}` };
  }
}

onBeforeUnmount(stopScanning);

const otpOptions = computed(() => ({ key: secret.value, timeStep: timeStep.value, algorithm: algorithm.value, digits: digitCount.value }));

const [tokens] = computedRefreshable(
  () => ({
    previous: generateTOTP({ ...otpOptions.value, now: now.value - timeStep.value * 1000 }),
    current: generateTOTP({ ...otpOptions.value, now: now.value }),
    next: generateTOTP({ ...otpOptions.value, now: now.value + timeStep.value * 1000 }),
  }),
  { throttle: 500 },
);

const keyUri = computed(() => buildKeyUri({
  secret: secret.value,
  app: issuer.value,
  account: account.value,
  algorithm: algorithm.value,
  digits: digitCount.value,
  period: timeStep.value,
}));

const { qrcode } = useQRCode({
  text: keyUri,
  color: {
    background: computed(() => (styleStore.isDarkTheme ? '#ffffff' : '#00000000')),
    foreground: '#000000',
  },
  options: { width: 210 },
});

const statusColor = computed(() => ({
  success: theme.value.successColor,
  warning: theme.value.warningColor,
  error: theme.value.errorColor,
})[importStatus.value?.type ?? 'success']);

const secretValidationRules = [
  {
    message: 'Secret should be a base32 string',
    validator: (value: string) => value.toUpperCase().match(/^[A-Z234567]+$/),
  },
  {
    message: 'Please set a secret',
    validator: (value: string) => value !== '',
  },
];
</script>

<template>
  <div style="max-width: 350px">
    <c-input-text
      v-model:value="secret"
      label="Secret"
      placeholder="Paste your TOTP secret..."
      mb-5
      :validation-rules="secretValidationRules"
    >
      <template #suffix>
        <c-tooltip tooltip="Generate a new random secret">
          <c-button circle variant="text" size="small" @click="refreshSecret">
            <icon-mdi-refresh />
          </c-button>
        </c-tooltip>
      </template>
    </c-input-text>

    <c-card title="Import from a QR code" mb-5>
      <c-file-upload
        accept="image/*"
        title="Drop a QR code image here, or click to select one. You can also paste an image (Ctrl+V) anywhere on the page."
        @file-upload="importFromImage"
      />

      <div v-if="isCameraSupported" mt-3 flex justify-center>
        <c-button v-if="!isScanning" data-test-id="start-camera-scan" @click="startScanning">
          <icon-mdi-camera mr-2 />
          Scan with camera
        </c-button>
        <c-button v-else @click="stopScanning">
          Stop camera
        </c-button>
      </div>

      <video v-if="isScanning" ref="videoElement" muted playsinline mt-3 w-full rounded />

      <div v-if="importStatus" data-test-id="qr-import-status" mt-3 :style="{ color: statusColor }">
        {{ importStatus.message }}
      </div>
    </c-card>

    <div mb-5 flex gap-2>
      <c-input-text v-model:value="issuer" label="Issuer" placeholder="Issuer..." flex-1 />
      <c-input-text v-model:value="account" label="Account" placeholder="Account..." flex-1 />
    </div>

    <div mb-5 flex gap-2>
      <c-select v-model:value="algorithm" label="Algorithm" :options="[...OTP_ALGORITHMS]" flex-1 data-test-id="otp-algorithm" />
      <n-form-item label="Digits" :show-feedback="false" flex-1>
        <n-input-number v-model:value="digits" :min="6" :max="10" data-test-id="otp-digits" />
      </n-form-item>
      <n-form-item label="Period (s)" :show-feedback="false" flex-1>
        <n-input-number v-model:value="period" :min="1" data-test-id="otp-period" />
      </n-form-item>
    </div>

    <div>
      <TokenDisplay :tokens="tokens" />

      <n-progress :percentage="(100 * interval) / timeStep" :color="theme.primaryColor" :show-indicator="false" />
      <div style="text-align: center">
        Next in {{ String(Math.floor(timeStep - interval)).padStart(2, '0') }}s
      </div>
    </div>
    <div mt-4 flex flex-col items-center justify-center gap-3>
      <n-image :src="qrcode" />
      <c-button :href="keyUri" target="_blank">
        Open Key URI in new tab
      </c-button>
    </div>
  </div>
  <div style="max-width: 350px">
    <InputCopyable
      label="Secret in hexadecimal"
      :value="base32toHex(secret)"
      readonly
      placeholder="Secret in hex will be displayed here"
      mb-5
    />

    <InputCopyable
      label="Epoch"
      :value="Math.floor(now / 1000).toString()"
      readonly
      mb-5
      placeholder="Epoch in sec will be displayed here"
    />

    <p>Iteration</p>

    <InputCopyable
      :value="String(getCounterFromTime({ now, timeStep }))"
      readonly
      label="Count:"
      label-position="left"
      label-width="90px"
      label-align="right"
      placeholder="Iteration count will be displayed here"
    />

    <InputCopyable
      :value="getCounterFromTime({ now, timeStep }).toString(16).padStart(16, '0')"
      readonly
      placeholder="Iteration count in hex will be displayed here"
      label-position="left"
      label-width="90px"
      label-align="right"
      label="Padded hex:"
    />
  </div>
</template>

<style lang="less" scoped>
.n-progress {
  margin-top: 10px;
  ::v-deep(.n-progress-graph-line-fill) {
    transition-duration: 0.05s !important;
  }
}

.token {
  text-align: center;
  &.token-current {
    font-size: 20px;
  }
}
</style>
