<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="text-xl font-bold text-slate-900">{{ t('orders.title') }}</h1>
      <RouterLink to="/orders/new" class="btn-primary">{{ t('orders.createTitle') }}</RouterLink>
    </div>

    <!-- Filters -->
    <div class="card p-4">
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <input
          v-model="filters.search"
          type="text"
          class="input-field lg:col-span-2"
          :placeholder="t('orders.searchPlaceholder')"
          @keyup.enter="fetchOrders(1)"
        />
        <select v-model="filters.status" class="input-field" @change="fetchOrders(1)">
          <option value="">{{ t('orders.orderStatus') }}: {{ t('common.all') }}</option>
          <option v-for="s in orderStatuses" :key="s" :value="s">{{ t(`statuses.${s}`) }}</option>
        </select>
        <select v-model="filters.paymentStatus" class="input-field" @change="fetchOrders(1)">
          <option value="">{{ t('orders.paymentStatus') }}: {{ t('common.all') }}</option>
          <option v-for="p in paymentStatuses" :key="p" :value="p">{{ t(`statuses.${p}`) }}</option>
        </select>
        <input v-model="filters.dateFrom" type="date" class="input-field" @change="fetchOrders(1)" />
        <input v-model="filters.dateTo" type="date" class="input-field" @change="fetchOrders(1)" />
      </div>
      <div class="mt-3 flex justify-end gap-2">
        <button type="button" class="btn-secondary px-3 py-1.5 text-xs" @click="resetFilters">
          {{ t('common.reset') }}
        </button>
        <button type="button" class="btn-primary px-3 py-1.5 text-xs" @click="fetchOrders(1)">
          {{ t('common.filter') }}
        </button>
      </div>
    </div>

    <div class="card overflow-hidden">
      <LoadingSpinner v-if="loading" />
      <template v-else-if="orders.length">
        <!-- Mobile Card List -->
        <div class="divide-y divide-slate-200 md:hidden">
          <div v-for="o in orders" :key="o.id" class="space-y-2.5 p-4">
            <div class="flex items-start justify-between gap-2">
              <div>
                <RouterLink :to="`/orders/${o.id}`" class="font-semibold text-emerald-700 hover:underline">
                  {{ o.orderNumber }}
                </RouterLink>
                <p class="text-xs text-slate-500">{{ formatDate(o.orderDate) }}</p>
              </div>
              <div class="flex flex-wrap justify-end gap-1.5">
                <StatusBadge :status="o.orderStatus" />
                <StatusBadge :status="o.paymentStatus" />
              </div>
            </div>
            <div class="flex items-center justify-between text-sm">
              <div>
                <p class="font-medium text-slate-900">{{ o.customer?.name }}</p>
                <p class="font-mono text-xs text-slate-500">{{ o.customer?.phone }}</p>
              </div>
              <div class="text-right">
                <p class="font-semibold text-slate-900">{{ formatBDT(o.totalAmount) }}</p>
                <p class="text-xs" :class="Number(o.dueAmount) > 0 ? 'text-rose-700' : 'text-emerald-700'">
                  {{ t('orders.dueAmount') }}: {{ formatBDT(o.dueAmount) }}
                </p>
              </div>
            </div>
            <div class="flex justify-end gap-3 border-t border-slate-100 pt-2 text-xs font-medium">
              <RouterLink :to="`/orders/${o.id}`" class="text-slate-700 hover:underline">{{ t('common.view') }}</RouterLink>
              <RouterLink :to="`/orders/${o.id}/invoice`" class="text-emerald-700 hover:underline">{{ t('invoice.title') }}</RouterLink>
            </div>
          </div>
        </div>

        <!-- Desktop Table -->
        <div class="hidden overflow-x-auto md:block">
          <table class="w-full text-left text-sm">
            <thead class="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
              <tr>
                <th class="px-4 py-3">{{ t('orders.orderNumber') }}</th>
                <th class="px-4 py-3">{{ t('common.date') }}</th>
                <th class="px-4 py-3">{{ t('orders.customer') }}</th>
                <th class="px-4 py-3 text-right">{{ t('orders.totalAmount') }}</th>
                <th class="px-4 py-3 text-right">{{ t('orders.dueAmount') }}</th>
                <th class="px-4 py-3">{{ t('orders.orderStatus') }}</th>
                <th class="px-4 py-3">{{ t('orders.paymentStatus') }}</th>
                <th class="px-4 py-3 text-right">{{ t('common.actions') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="o in orders" :key="o.id" class="hover:bg-slate-50">
                <td class="px-4 py-3">
                  <RouterLink :to="`/orders/${o.id}`" class="font-semibold text-emerald-700 hover:underline">
                    {{ o.orderNumber }}
                  </RouterLink>
                  <p class="font-mono text-[11px] text-slate-500">{{ o.invoiceNumber }}</p>
                </td>
                <td class="px-4 py-3 text-xs text-slate-600">{{ formatDate(o.orderDate) }}</td>
                <td class="px-4 py-3">
                  <p class="font-medium text-slate-900">{{ o.customer?.name }}</p>
                  <p class="font-mono text-xs text-slate-500">{{ o.customer?.phone }}</p>
                </td>
                <td class="px-4 py-3 text-right font-medium">{{ formatBDT(o.totalAmount) }}</td>
                <td class="px-4 py-3 text-right font-medium" :class="Number(o.dueAmount) > 0 ? 'text-rose-700' : 'text-emerald-700'">
                  {{ formatBDT(o.dueAmount) }}
                </td>
                <td class="px-4 py-3"><StatusBadge :status="o.orderStatus" /></td>
                <td class="px-4 py-3"><StatusBadge :status="o.paymentStatus" /></td>
                <td class="px-4 py-3 text-right">
                  <div class="inline-flex gap-2.5 text-xs font-medium">
                    <RouterLink :to="`/orders/${o.id}`" class="text-slate-700 hover:underline">
                      {{ t('common.view') }}
                    </RouterLink>
                    <RouterLink :to="`/orders/${o.id}/invoice`" class="text-emerald-700 hover:underline">
                      {{ t('invoice.title') }}
                    </RouterLink>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <PaginationBar :meta="meta" @change="fetchOrders" />
      </template>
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
import StatusBadge from '@/components/StatusBadge.vue';
import PaginationBar from '@/components/PaginationBar.vue';

const ui = useUiStore();
const { t } = useI18n();

const orderStatuses = ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'RETURNED'];
const paymentStatuses = ['UNPAID', 'PARTIAL', 'PAID'];

const filters = reactive({
  search: '',
  status: '',
  paymentStatus: '',
  dateFrom: '',
  dateTo: '',
});

const orders = ref([]);
const meta = ref(null);
const loading = ref(true);

async function fetchOrders(page = 1) {
  loading.value = true;
  try {
    const { data } = await api.get('/orders', {
      params: {
        page,
        search: filters.search || undefined,
        status: filters.status || undefined,
        paymentStatus: filters.paymentStatus || undefined,
        dateFrom: filters.dateFrom || undefined,
        dateTo: filters.dateTo || undefined,
      },
    });
    orders.value = data.data || [];
    meta.value = data.meta || null;
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    loading.value = false;
  }
}

function resetFilters() {
  filters.search = '';
  filters.status = '';
  filters.paymentStatus = '';
  filters.dateFrom = '';
  filters.dateTo = '';
  fetchOrders(1);
}

onMounted(() => fetchOrders(1));
</script>
