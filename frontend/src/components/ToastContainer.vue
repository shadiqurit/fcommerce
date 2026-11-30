<template>
  <div class="no-print fixed right-4 top-4 z-50 flex w-full max-w-sm flex-col gap-2">
    <div
      v-for="toast in ui.toasts"
      :key="toast.id"
      class="flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-sm shadow-md"
      :class="{
        'border-emerald-200 bg-emerald-50 text-emerald-900': toast.type === 'success',
        'border-rose-200 bg-rose-50 text-rose-900': toast.type === 'error',
        'border-amber-200 bg-amber-50 text-amber-900': toast.type === 'warning',
        'border-slate-200 bg-white text-slate-900': toast.type === 'info',
      }"
    >
      <span class="font-medium">{{ toast.message }}</span>
      <button
        type="button"
        class="text-xs opacity-60 hover:opacity-100"
        @click="ui.dismissToast(toast.id)"
      >
        ✕
      </button>
    </div>
  </div>
</template>

<script setup>
import { useUiStore } from '@/stores/ui.js';
const ui = useUiStore();
</script>
