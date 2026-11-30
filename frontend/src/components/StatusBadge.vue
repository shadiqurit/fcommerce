<template>
  <span
    class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium"
    :class="badgeClass"
  >
    {{ t(`statuses.${status}`) }}
  </span>
</template>

<script setup>
import { computed } from 'vue';
import { useI18n } from '@/i18n/index.js';

const props = defineProps({
  status: { type: String, required: true },
});

const { t } = useI18n();

const badgeClass = computed(() => {
  switch (props.status) {
    case 'PENDING':
      return 'bg-amber-100 text-amber-800';
    case 'CONFIRMED':
      return 'bg-sky-100 text-sky-800';
    case 'PROCESSING':
      return 'bg-indigo-100 text-indigo-800';
    case 'SHIPPED':
      return 'bg-purple-100 text-purple-800';
    case 'DELIVERED':
    case 'PAID':
      return 'bg-emerald-100 text-emerald-800';
    case 'CANCELLED':
    case 'UNPAID':
      return 'bg-rose-100 text-rose-800';
    case 'RETURNED':
    case 'PARTIAL':
      return 'bg-orange-100 text-orange-800';
    default:
      return 'bg-slate-100 text-slate-700';
  }
});
</script>
