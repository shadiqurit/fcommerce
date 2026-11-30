<template>
  <div class="flex flex-col items-center justify-center py-12 text-center">
    <p class="text-sm font-medium text-slate-700">{{ title || t('common.noData') }}</p>
    <p v-if="description" class="mt-1 text-xs text-slate-500">{{ description }}</p>
    <div v-if="$slots.default" class="mt-4">
      <slot />
    </div>
  </div>
</template>

<script setup>
import { useI18n } from '@/i18n/index.js';
defineProps({
  title: { type: String, default: '' },
  description: { type: String, default: '' },
});
const { t } = useI18n();
</script>
