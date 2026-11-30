<template>
  <div class="flex items-center justify-center py-12">
    <div class="h-6 w-6 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent"></div>
    <span class="ml-3 text-sm text-slate-500">{{ t('common.loading') }}</span>
  </div>
</template>

<script setup>
import { useI18n } from '@/i18n/index.js';
const { t } = useI18n();
</script>
