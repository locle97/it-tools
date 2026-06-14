<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { convertImage, outputFormats } from './image-converter.service';

const { t } = useI18n();

const inputFile = ref<File | null>(null);
const inputPreviewUrl = ref('');
const outputPreviewUrl = ref('');
const outputBytes = ref<Uint8Array | null>(null);
const targetFormat = ref('Png');
const quality = ref(80);
const resizeWidth = ref<number | null>(null);
const resizeHeight = ref<number | null>(null);
const isLoading = ref(false);
const errorMessage = ref('');

function revoke(url: string) {
  if (url) {
    URL.revokeObjectURL(url);
  }
}

function onFileUpload(file: File) {
  errorMessage.value = '';
  outputBytes.value = null;
  revoke(outputPreviewUrl.value);
  outputPreviewUrl.value = '';
  revoke(inputPreviewUrl.value);
  inputFile.value = file;
  inputPreviewUrl.value = URL.createObjectURL(file);
}

async function handleConvert() {
  if (!inputFile.value) {
    return;
  }

  isLoading.value = true;
  errorMessage.value = '';

  try {
    const { bytes, blob } = await convertImage({
      file: inputFile.value,
      format: targetFormat.value,
      quality: quality.value,
      width: resizeWidth.value ?? undefined,
      height: resizeHeight.value ?? undefined,
    });
    revoke(outputPreviewUrl.value);
    outputBytes.value = bytes;
    outputPreviewUrl.value = URL.createObjectURL(blob);
  }
  catch (error) {
    errorMessage.value = error instanceof Error ? error.message : t('tools.image-converter.conversion-failed');
  }
  finally {
    isLoading.value = false;
  }
}

function downloadOutput() {
  if (!outputPreviewUrl.value || !inputFile.value) {
    return;
  }

  const extension = targetFormat.value.toLowerCase();
  const baseName = inputFile.value.name.replace(/\.[^.]+$/, '');
  const anchor = document.createElement('a');
  anchor.href = outputPreviewUrl.value;
  anchor.download = `${baseName}.${extension}`;
  anchor.click();
}

const inputSize = computed(() => inputFile.value?.size ?? 0);
const outputSize = computed(() => outputBytes.value?.byteLength ?? 0);
const sizeReduction = computed(() => {
  if (!inputSize.value || !outputSize.value) {
    return null;
  }
  return Math.round((1 - outputSize.value / inputSize.value) * 100);
});

// HEIC/HEIF can be decoded for conversion, but browsers cannot render it in an
// <img>, so we skip the input preview for those files and show a hint instead.
const HEIC_EXTENSIONS = /\.(?:heic|heif)$/i;
const inputIsPreviewable = computed(() => !!inputFile.value && !HEIC_EXTENSIONS.test(inputFile.value.name));

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

onBeforeUnmount(() => {
  revoke(inputPreviewUrl.value);
  revoke(outputPreviewUrl.value);
});
</script>

<template>
  <c-card :title="t('tools.image-converter.title')">
    <c-file-upload
      accept="image/*,.heic,.heif"
      title="Drag and drop an image here, or click to select a file"
      mb-4
      @file-upload="onFileUpload"
    />

    <c-select
      v-model:value="targetFormat"
      :label="t('tools.image-converter.output-format')"
      :options="outputFormats"
      mb-4
    />

    <div mb-4>
      <div mb-2 op-70>
        {{ t('tools.image-converter.quality') }}: {{ quality }}
      </div>
      <n-slider v-model:value="quality" :min="1" :max="100" :step="1" />
      <div text-sm op-50>
        {{ t('tools.image-converter.quality-hint') }}
      </div>
    </div>

    <div mb-2 op-70>
      {{ t('tools.image-converter.resize') }}
    </div>
    <div flex flex-wrap items-end gap-3>
      <div min-w-120px flex-1>
        <n-input-number v-model:value="resizeWidth" :min="1" :placeholder="t('tools.image-converter.width')" clearable w-full />
      </div>
      <div min-w-120px flex-1>
        <n-input-number v-model:value="resizeHeight" :min="1" :placeholder="t('tools.image-converter.height')" clearable w-full />
      </div>
    </div>
    <div mb-4 text-sm op-50>
      {{ t('tools.image-converter.resize-hint') }}
    </div>

    <div v-if="inputPreviewUrl" flex flex-wrap gap-4>
      <div flex-1>
        <div mb-2 op-70>
          {{ t('tools.image-converter.input') }} · {{ formatBytes(inputSize) }}
        </div>
        <img v-if="inputIsPreviewable" :src="inputPreviewUrl" alt="input preview" max-h-200px max-w-full rounded>
        <div v-else text-sm op-50>
          {{ t('tools.image-converter.no-input-preview') }}
        </div>
      </div>

      <div v-if="outputPreviewUrl" flex-1>
        <div mb-2 op-70>
          {{ t('tools.image-converter.output') }} · {{ formatBytes(outputSize) }}
          <span v-if="sizeReduction !== null && sizeReduction > 0" text-green>(−{{ sizeReduction }}%)</span>
        </div>
        <img :src="outputPreviewUrl" alt="output preview" max-h-200px max-w-full rounded>
      </div>
    </div>

    <n-alert v-if="errorMessage" type="error" mt-4>
      {{ errorMessage }}
    </n-alert>

    <div mt-4 flex justify-center gap-3>
      <c-button :disabled="!inputFile || isLoading" :loading="isLoading" @click="handleConvert">
        {{ isLoading ? t('tools.image-converter.converting') : t('tools.image-converter.convert') }}
      </c-button>

      <c-button v-if="outputPreviewUrl" @click="downloadOutput">
        {{ t('tools.image-converter.download', { format: targetFormat.toUpperCase() }) }}
      </c-button>
    </div>
  </c-card>
</template>

<style lang="less" scoped>
::v-deep(.n-upload-trigger) {
  width: 100%;
}
</style>
