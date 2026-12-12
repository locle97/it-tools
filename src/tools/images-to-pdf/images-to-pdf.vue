<script setup lang="ts">
import { ArrowDown, ArrowUp, GripVertical, SortAscendingLetters, Trash } from '@vicons/tabler';
import { useI18n } from 'vue-i18n';
import Draggable from 'vuedraggable';
import type { PageOrientation, PageSize } from './images-to-pdf.service';
import { createPdfFromImages, toEmbeddableImage } from './images-to-pdf.service';

interface ImageItem {
  id: number
  file: File
  previewUrl: string
}

const { t } = useI18n();

const images = ref<ImageItem[]>([]);
const pageSize = ref<PageSize>('fit');
const orientation = ref<PageOrientation>('auto');
const marginMm = ref<number | null>(0);
const fileName = ref('images.pdf');
const isLoading = ref(false);
const errorMessage = ref('');

let nextId = 0;

const pageSizeOptions = computed(() => [
  { label: t('tools.images-to-pdf.page-size-fit'), value: 'fit' },
  { label: 'A4', value: 'a4' },
  { label: 'Letter', value: 'letter' },
]);

const orientationOptions = computed(() => [
  { label: t('tools.images-to-pdf.orientation-auto'), value: 'auto' },
  { label: t('tools.images-to-pdf.orientation-portrait'), value: 'portrait' },
  { label: t('tools.images-to-pdf.orientation-landscape'), value: 'landscape' },
]);

function onFilesUpload(files: File[]) {
  errorMessage.value = '';
  const accepted = files.filter(file => file.type.startsWith('image/'));
  if (accepted.length < files.length) {
    errorMessage.value = t('tools.images-to-pdf.skipped-files', { count: files.length - accepted.length }, files.length - accepted.length);
  }
  images.value.push(...accepted.map(file => ({ id: nextId++, file, previewUrl: URL.createObjectURL(file) })));
}

function removeImage(index: number) {
  const [removed] = images.value.splice(index, 1);
  if (removed) {
    URL.revokeObjectURL(removed.previewUrl);
  }
}

function moveImage(index: number, delta: number) {
  const target = index + delta;
  if (target < 0 || target >= images.value.length) {
    return;
  }
  const [item] = images.value.splice(index, 1);
  images.value.splice(target, 0, item);
}

function sortByName() {
  images.value.sort((a, b) => a.file.name.localeCompare(b.file.name, undefined, { numeric: true, sensitivity: 'base' }));
}

function reverseOrder() {
  images.value.reverse();
}

function clearAll() {
  images.value.forEach(({ previewUrl }) => URL.revokeObjectURL(previewUrl));
  images.value = [];
  errorMessage.value = '';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function createPdf() {
  if (images.value.length === 0) {
    return;
  }

  isLoading.value = true;
  errorMessage.value = '';

  try {
    const embeddables = [];
    for (const { file } of images.value) {
      try {
        embeddables.push(await toEmbeddableImage(file));
      }
      catch {
        throw new Error(t('tools.images-to-pdf.unreadable-image', { name: file.name }));
      }
    }

    const bytes = await createPdfFromImages(embeddables, {
      pageSize: pageSize.value,
      orientation: orientation.value,
      margin: ((marginMm.value ?? 0) * 72) / 25.4,
    });

    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    const name = fileName.value.trim() || 'images';
    anchor.download = /\.pdf$/i.test(name) ? name : `${name}.pdf`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  catch (error) {
    errorMessage.value = error instanceof Error ? error.message : t('tools.images-to-pdf.creation-failed');
  }
  finally {
    isLoading.value = false;
  }
}

onBeforeUnmount(() => {
  images.value.forEach(({ previewUrl }) => URL.revokeObjectURL(previewUrl));
});
</script>

<template>
  <c-card>
    <c-file-upload
      multiple
      accept="image/*"
      :title="t('tools.images-to-pdf.upload-title')"
      mb-4
      @files-upload="onFilesUpload"
    />

    <div flex flex-wrap gap-3>
      <c-select v-model:value="pageSize" :label="t('tools.images-to-pdf.page-size')" :options="pageSizeOptions" min-w-150px flex-1 />
      <c-select
        v-if="pageSize !== 'fit'"
        v-model:value="orientation"
        :label="t('tools.images-to-pdf.orientation')"
        :options="orientationOptions"
        min-w-150px flex-1
      />
      <div min-w-150px flex-1>
        <div mb-1 op-70>
          {{ t('tools.images-to-pdf.margin') }}
        </div>
        <n-input-number v-model:value="marginMm" :min="0" :max="100" w-full />
      </div>
    </div>

    <c-input-text
      v-model:value="fileName"
      :label="t('tools.images-to-pdf.file-name')"
      placeholder="images.pdf"
      mt-3
    />

    <n-alert v-if="errorMessage" type="error" mt-4>
      {{ errorMessage }}
    </n-alert>
  </c-card>

  <c-card v-if="images.length > 0" mt-5>
    <div mb-3 flex flex-wrap items-center justify-between gap-2>
      <div op-70>
        {{ t('tools.images-to-pdf.pages-count', { count: images.length }, images.length) }} · {{ t('tools.images-to-pdf.reorder-hint') }}
      </div>
      <div flex gap-2>
        <c-button size="small" @click="sortByName">
          <n-icon :component="SortAscendingLetters" mr-1 />
          {{ t('tools.images-to-pdf.sort-by-name') }}
        </c-button>
        <c-button size="small" @click="reverseOrder">
          {{ t('tools.images-to-pdf.reverse') }}
        </c-button>
        <c-button size="small" @click="clearAll">
          {{ t('tools.images-to-pdf.clear') }}
        </c-button>
      </div>
    </div>

    <Draggable
      v-model="images"
      item-key="id"
      handle=".drag-handle"
      ghost-class="ghost-image"
      data-test-id="image-list"
      flex flex-col gap-2
    >
      <template #item="{ element, index }">
        <div class="image-row" flex items-center gap-3 rounded p-2 data-test-id="image-row">
          <n-icon class="drag-handle" :component="GripVertical" size="20" cursor-move op-50 />
          <div w-6 text-right font-bold op-70>
            {{ index + 1 }}
          </div>
          <img :src="element.previewUrl" :alt="element.file.name" h-14 w-14 rounded object-contain>
          <div min-w-0 flex-1>
            <div truncate>
              {{ element.file.name }}
            </div>
            <div text-sm op-50>
              {{ formatBytes(element.file.size) }}
            </div>
          </div>
          <c-button circle variant="text" size="small" :disabled="index === 0" :aria-label="t('tools.images-to-pdf.move-up')" @click="moveImage(index, -1)">
            <n-icon :component="ArrowUp" />
          </c-button>
          <c-button circle variant="text" size="small" :disabled="index === images.length - 1" :aria-label="t('tools.images-to-pdf.move-down')" @click="moveImage(index, 1)">
            <n-icon :component="ArrowDown" />
          </c-button>
          <c-button circle variant="text" size="small" :aria-label="t('tools.images-to-pdf.remove')" @click="removeImage(index)">
            <n-icon :component="Trash" />
          </c-button>
        </div>
      </template>
    </Draggable>

    <div mt-4 flex justify-center>
      <c-button :disabled="isLoading" :loading="isLoading" @click="createPdf">
        {{ isLoading ? t('tools.images-to-pdf.creating') : t('tools.images-to-pdf.create') }}
      </c-button>
    </div>
  </c-card>
</template>

<style lang="less" scoped>
::v-deep(.n-upload-trigger) {
  width: 100%;
}

.image-row {
  background-color: rgba(127, 127, 127, 0.08);
}

.ghost-image {
  opacity: 0.4;
}
</style>
