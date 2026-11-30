<template>
  <div
    v-if="ui.confirmState.open"
    class="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
  >
    <div class="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
      <h3 class="text-base font-semibold text-slate-900">{{ ui.confirmState.title }}</h3>
      <p class="mt-2 text-sm text-slate-600">{{ ui.confirmState.message }}</p>
      <div class="mt-6 flex justify-end gap-3">
        <button type="button" class="btn-secondary" @click="ui.resolveConfirm(false)">
          {{ t('common.cancel') }}
        </button>
        <button
          type="button"
          :class="ui.confirmState.danger ? 'btn-danger' : 'btn-primary'"
          @click="ui.resolveConfirm(true)"
        >
          {{ ui.confirmState.confirmText || t('common.confirm') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { useUiStore } from '@/stores/ui.js';
import { useI18n } from '@/i18n/index.js';

const ui = useUiStore();
const { t } = useI18n();
</script>
