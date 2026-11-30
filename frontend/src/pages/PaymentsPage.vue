<template>
  <div class="space-y-5">
    <div>
      <h1 class="text-xl font-bold text-slate-900">{{ t('payments.title') }}</h1>
      <p class="text-sm text-slate-500">{{ t('payments.subtitle') }}</p>
      <p class="mt-1 text-xs text-amber-700">{{ t('payments.manualNotice') }}</p>
    </div>

    <div class="card p-4">
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <input
          v-model="filters.search"
          type="text"
          class="input-field lg:col-span-2"
          placeholder="Search order #, TrxID, phone..."
          @keyup.enter="fetchPayments(1)"
        />
        <select v-model="filters.paymentMethod" class="input-field" @change="fetchPayments(1)">
          <option value="">{{ t('payments.method') }}: {{ t('common.all') }}</option>
          <option v-for="m in methods" :key="m" :value="m">{{ t(`paymentMethods.${m}`) }}</option>
        </select>
        <input v-model="filters.dateFrom" type="date" class="input-field" @change="fetchPayments(1)" />
        <input v-model="filters.dateTo" type="date" class="input-field" @change="fetchPayments(1)" />
      </div>
    </div>

    <div class="card overflow-hidden">
      <LoadingSpinner v-if="loading" />
      <div v-else-if="payments.length" class="overflow-x-auto">
        <table class="w-full text-left text-sm">
          <thead class="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
            <tr>
              <th class="px-4 py-3">{{ t('payments.paymentDate') }}</th>
              <th class="px-4 py-3">{{ t('orders.orderNumber') }}</th>
              <th class="px-4 py-3">{{ t('orders.customer') }}</th>
              <th class="px-4 py-3">{{ t('payments.method') }}</th>
              <th class="px-4 py-3">{{ t('payments.transactionId') }}</th>
              <th class="px-4 py-3 text-right">{{ t('common.amount') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="p in payments" :key="p.id" class="hover:bg-slate-50">
              <td class="px-4 py-3 text-xs text-slate-600">{{ formatDate(p.paymentDate, true) }}</td>
              <td class="px-4 py-3 font-medium">
                <RouterLink :to="`/orders/${p.orderId}`" class="text-emerald-700 hover:underline">
                  {{ p.order?.orderNumber }}
                </RouterLink>
              </td>
              <td class="px-4 py-3">
                <p class="font-medium text-slate-900">{{ p.order?.customer?.name }}</p>
                <p class="font-mono text-xs text-slate-500">{{ p.order?.customer?.phone }}</p>
              </td>
              <td class="px-4 py-3">{{ t(`paymentMethods.${p.paymentMethod}`) }}</td>
              <td class="px-4 py-3 font-mono text-xs text-slate-600">{{ p.transactionId || '—' }}</td>
              <td class="px-4 py-3 text-right font-semibold text-emerald-700">{{ formatBDT(p.amount) }}</td>
            </tr>
          </tbody>
        </table>
        <PaginationBar :meta="meta" @change="fetchPayments" />
      </div>
      <EmptyState v-else />
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue';
import { api, getApiErrorMessage } from '@/services/api.js';
import { useUiStore } from '@/stores/ui.js';
import { useI18n } from '@/i18n/index.js';
import { formatBDT, formatDate } from '@/composables/useFormat.js';
import LoadingSpinner from '@/components/LoadingSpinner.vue';
import EmptyState from '@/components/EmptyState.vue';
import PaginationBar from '@/components/PaginationBar.vue';

const ui = useUiStore();
const { t } = useI18n();

const methods = ['CASH', 'BKASH', 'NAGAD', 'ROCKET', 'BANK', 'COD', 'OTHER'];
const filters = reactive({ search: '', paymentMethod: '', dateFrom: '', dateTo: '' });
const payments = ref([]);
const meta = ref(null);
const loading = ref(true);

async function fetchPayments(page = 1) {
  loading.value = true;
  try {
    const { data } = await api.get('/payments', {
      params: {
        page,
        search: filters.search || undefined,
        paymentMethod: filters.paymentMethod || undefined,
        dateFrom: filters.dateFrom || undefined,
        dateTo: filters.dateTo || undefined,
      },
    });
    payments.value = data.data || [];
    meta.value = data.meta || null;
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    loading.value = false;
  }
}

onMounted(() => fetchPayments(1));
</script>
