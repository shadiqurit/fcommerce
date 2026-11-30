<template>
  <div
    v-if="meta && meta.totalPages > 1"
    class="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm"
  >
    <span class="text-slate-600">
      {{ t('common.pageOf', { page: meta.page, total: meta.totalPages }) }}
    </span>
    <div class="flex gap-2">
      <button
        type="button"
        class="btn-secondary px-3 py-1.5 text-xs"
        :disabled="!meta.hasPrev"
        @click="$emit('change', meta.page - 1)"
      >
        {{ t('common.previous') }}
      </button>
      <button
        type="button"
        class="btn-secondary px-3 py-1.5 text-xs"
        :disabled="!meta.hasNext"
        @click="$emit('change', meta.page + 1)"
      >
        {{ t('common.next') }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { useI18n } from '@/i18n/index.js';
defineProps({
  meta: { type: Object, default: null },
});
defineEmits(['change']);
const { t } = useI18n();
</script>
