<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="text-xl font-bold text-slate-900">{{ t('orders.title') }}</h1>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn-secondary text-xs" @click="exportCsv">
          Export CSV
        </button>
        <button type="button" class="btn-secondary text-xs" @click="importOpen = true">
          Import CSV
        </button>
        <RouterLink to="/orders/new" class="btn-primary">{{ t('orders.createTitle') }}</RouterLink>
      </div>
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

    <!-- Bulk Import CSV Modal -->
    <div
      v-if="importOpen"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <div class="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div class="flex items-center justify-between">
          <h3 class="text-base font-bold text-slate-900">Bulk Import Orders (CSV / Excel)</h3>
          <button type="button" class="text-xs font-medium text-emerald-700 hover:underline" @click="downloadSampleCsv">
            Download Sample CSV
          </button>
        </div>
        <p class="mt-1 text-xs text-slate-500">
          Required columns: <code>customer_name, customer_phone, product_name (or sku), quantity, unit_price</code>
        </p>

        <div class="mt-4 space-y-3">
          <input type="file" accept=".csv,text/csv" class="input-field text-xs" @change="handleCsvFile" />
          <textarea
            v-model="csvText"
            rows="6"
            class="input-field font-mono text-xs"
            placeholder="customer_name,customer_phone,product_name,quantity,unit_price,delivery_charge,advance_amount"
          ></textarea>

          <div v-if="importResult" class="rounded-lg bg-slate-50 p-3 text-xs">
            <p class="font-semibold text-emerald-700">
              Imported: {{ importResult.importedCount }} / {{ importResult.totalRows }}
              <span v-if="importResult.failedCount" class="ml-2 text-rose-700">Failed: {{ importResult.failedCount }}</span>
            </p>
            <ul v-if="importResult.errors?.length" class="mt-1 space-y-0.5 text-rose-700">
              <li v-for="e in importResult.errors.slice(0, 5)" :key="e.row">Row {{ e.row }}: {{ e.message }}</li>
            </ul>
          </div>

          <div class="flex justify-end gap-2 pt-2">
            <button type="button" class="btn-secondary" @click="importOpen = false">{{ t('common.close') }}</button>
            <button type="button" class="btn-primary" :disabled="importing || !csvText.trim()" @click="submitImportCsv">
              {{ importing ? t('common.saving') : 'Import Orders' }}
            </button>
          </div>
        </div>
      </div>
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
const importOpen = ref(false);
const importing = ref(false);
const csvText = ref('');
const importResult = ref(null);

async function exportCsv() {
  try {
    const res = await api.get('/orders/export', {
      params: {
        search: filters.search || undefined,
        status: filters.status || undefined,
        paymentStatus: filters.paymentStatus || undefined,
        dateFrom: filters.dateFrom || undefined,
        dateTo: filters.dateTo || undefined,
      },
      responseType: 'blob',
    });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    ui.notify('Orders exported to CSV');
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  }
}

function downloadSampleCsv() {
  const sample = [
    'customer_name,customer_phone,address,district,product_name,sku,quantity,unit_price,discount,delivery_charge,advance_amount,payment_method,courier_name,note',
    'Tasnim Akter,01711223344,"House 12, Dhanmondi",Dhaka,Jamdani Sharee,,1,2500,100,120,500,BKASH,Steadfast,Call before delivery',
  ].join('\r\n');
  const blob = new Blob([`\uFEFF${sample}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'picof-orders-sample.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function handleCsvFile(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    csvText.value = String(reader.result || '');
  };
  reader.readAsText(file);
}

async function submitImportCsv() {
  importing.value = true;
  importResult.value = null;
  try {
    const { data } = await api.post('/orders/import', { csvText: csvText.value });
    importResult.value = data.data;
    ui.notify(`Imported ${data.data.importedCount} orders`);
    await fetchOrders(1);
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    importing.value = false;
  }
}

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
