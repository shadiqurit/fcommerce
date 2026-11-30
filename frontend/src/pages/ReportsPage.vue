<template>
  <div class="space-y-5">
    <div>
      <h1 class="text-xl font-bold text-slate-900">{{ t('reports.title') }}</h1>
      <p class="text-sm text-slate-500">{{ t('reports.subtitle') }}</p>
    </div>

    <!-- Upgrade Notice for FREE plan -->
    <div v-if="!reportsAllowed" class="card border-amber-200 bg-amber-50 p-6 text-center">
      <h2 class="text-base font-bold text-amber-900">Reports require STARTER, PRO, or ENTERPRISE plan</h2>
      <p class="mt-1 text-sm text-amber-800">
        Your current plan ({{ auth.activeShop?.planLimits?.code || 'FREE' }}) does not include advanced reports. Contact Super Admin to upgrade your shop plan.
      </p>
    </div>

    <template v-else>
    <!-- Date Range & GroupBy Controls -->
    <div class="card p-4">
      <div class="flex flex-wrap items-end gap-3">
        <div>
          <label class="label-text">{{ t('common.from') }}</label>
          <input v-model="dateFrom" type="date" class="input-field" />
        </div>
        <div>
          <label class="label-text">{{ t('common.to') }}</label>
          <input v-model="dateTo" type="date" class="input-field" />
        </div>
        <div v-if="activeTab === 'sales'">
          <label class="label-text">{{ t('reports.groupBy') }}</label>
          <select v-model="groupBy" class="input-field">
            <option value="daily">{{ t('reports.daily') }}</option>
            <option value="monthly">{{ t('reports.monthly') }}</option>
          </select>
        </div>
        <button type="button" class="btn-primary" @click="loadReport">{{ t('common.filter') }}</button>
      </div>
    </div>

    <!-- Report Tabs -->
    <div class="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        type="button"
        class="rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors"
        :class="activeTab === tab.id ? 'bg-emerald-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'"
        @click="switchTab(tab.id)"
      >
        {{ t(tab.labelKey) }}
      </button>
    </div>

    <LoadingSpinner v-if="loading" />

    <!-- Sales Report -->
    <div v-else-if="activeTab === 'sales' && reportData" class="space-y-5">
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div class="card p-4">
          <p class="text-xs text-slate-500">{{ t('reports.orderValue') }}</p>
          <p class="mt-1 text-xl font-bold text-slate-900">{{ formatBDT(reportData.summary.orderValue) }}</p>
          <p class="mt-1 text-xs text-slate-500">Orders: {{ reportData.summary.activeOrders }}</p>
        </div>
        <div class="card p-4">
          <p class="text-xs text-emerald-700">{{ t('reports.collectedPayments') }}</p>
          <p class="mt-1 text-xl font-bold text-emerald-700">{{ formatBDT(reportData.summary.collectedPayments) }}</p>
        </div>
        <div class="card p-4">
          <p class="text-xs text-rose-700">{{ t('reports.outstandingReceivables') }}</p>
          <p class="mt-1 text-xl font-bold text-rose-700">{{ formatBDT(reportData.summary.outstandingReceivables) }}</p>
        </div>
        <div class="card p-4">
          <p class="text-xs text-slate-500">Gross / Net Profit</p>
          <p class="mt-1 text-xl font-bold text-emerald-700">{{ formatBDT(reportData.summary.grossProfit) }}</p>
          <p class="mt-1 text-xs text-slate-500">
            Net: {{ formatBDT(reportData.summary.netProfit) }} · Cost: {{ formatBDT(reportData.summary.totalCost) }}
          </p>
        </div>
      </div>

      <div class="card overflow-hidden">
        <table v-if="reportData.breakdown?.length" class="w-full text-left text-sm">
          <thead class="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th class="px-4 py-3">{{ t('common.date') }}</th>
              <th class="px-4 py-3 text-right">{{ t('nav.orders') }}</th>
              <th class="px-4 py-3 text-right">{{ t('reports.orderValue') }}</th>
              <th class="px-4 py-3 text-right">{{ t('reports.collectedPayments') }}</th>
              <th class="px-4 py-3 text-right">{{ t('nav.expenses') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="row in reportData.breakdown" :key="row.period">
              <td class="px-4 py-3 font-medium">{{ row.period }}</td>
              <td class="px-4 py-3 text-right">{{ row.orderCount }}</td>
              <td class="px-4 py-3 text-right font-medium">{{ formatBDT(row.orderValue) }}</td>
              <td class="px-4 py-3 text-right text-emerald-700">{{ formatBDT(row.collectedPayments) }}</td>
              <td class="px-4 py-3 text-right text-rose-700">{{ formatBDT(row.expenses) }}</td>
            </tr>
          </tbody>
        </table>
        <EmptyState v-else />
      </div>
    </div>

    <!-- Orders Status Report -->
    <div v-else-if="activeTab === 'orders' && reportData" class="card overflow-hidden">
      <table v-if="reportData.statuses?.length" class="w-full text-left text-sm">
        <thead class="bg-slate-50 text-xs text-slate-500">
          <tr>
            <th class="px-4 py-3">{{ t('orders.orderStatus') }}</th>
            <th class="px-4 py-3 text-right">{{ t('nav.orders') }}</th>
            <th class="px-4 py-3 text-right">{{ t('reports.orderValue') }}</th>
            <th class="px-4 py-3 text-right">{{ t('orders.dueAmount') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr v-for="s in reportData.statuses" :key="s.orderStatus">
            <td class="px-4 py-3"><StatusBadge :status="s.orderStatus" /></td>
            <td class="px-4 py-3 text-right">{{ s.orderCount }}</td>
            <td class="px-4 py-3 text-right font-medium">{{ formatBDT(s.orderValue) }}</td>
            <td class="px-4 py-3 text-right text-rose-700">{{ formatBDT(s.outstandingDue) }}</td>
          </tr>
        </tbody>
      </table>
      <EmptyState v-else />
    </div>

    <!-- Payments Report -->
    <div v-else-if="activeTab === 'payments' && reportData" class="card overflow-hidden">
      <div class="border-b border-slate-200 px-5 py-3.5 text-sm">
        {{ t('reports.collectedPayments') }}: <span class="font-bold text-emerald-700">{{ formatBDT(reportData.totalCollected) }}</span>
      </div>
      <table v-if="reportData.methods?.length" class="w-full text-left text-sm">
        <thead class="bg-slate-50 text-xs text-slate-500">
          <tr>
            <th class="px-4 py-3">{{ t('payments.method') }}</th>
            <th class="px-4 py-3 text-right">Transactions</th>
            <th class="px-4 py-3 text-right">{{ t('common.amount') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr v-for="m in reportData.methods" :key="m.paymentMethod">
            <td class="px-4 py-3 font-medium">{{ t(`paymentMethods.${m.paymentMethod}`) }}</td>
            <td class="px-4 py-3 text-right">{{ m.transactionCount }}</td>
            <td class="px-4 py-3 text-right font-semibold text-emerald-700">{{ formatBDT(m.totalCollected) }}</td>
          </tr>
        </tbody>
      </table>
      <EmptyState v-else />
    </div>

    <!-- Products Report -->
    <div v-else-if="activeTab === 'products' && reportData" class="card overflow-hidden">
      <table v-if="reportData.products?.length" class="w-full text-left text-sm">
        <thead class="bg-slate-50 text-xs text-slate-500">
          <tr>
            <th class="px-4 py-3">{{ t('products.productName') }}</th>
            <th class="px-4 py-3 text-right">{{ t('orders.qty') }}</th>
            <th class="px-4 py-3 text-right">{{ t('reports.orderValue') }}</th>
            <th class="px-4 py-3 text-right">Cost</th>
            <th class="px-4 py-3 text-right">Gross Profit</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr v-for="(p, idx) in reportData.products" :key="idx">
            <td class="px-4 py-3 font-medium">{{ p.productName }}</td>
            <td class="px-4 py-3 text-right">{{ p.quantitySold }}</td>
            <td class="px-4 py-3 text-right font-semibold">{{ formatBDT(p.orderValue) }}</td>
            <td class="px-4 py-3 text-right text-slate-600">{{ formatBDT(p.totalCost) }}</td>
            <td class="px-4 py-3 text-right font-semibold text-emerald-700">{{ formatBDT(p.grossProfit) }}</td>
          </tr>
        </tbody>
      </table>
      <EmptyState v-else />
    </div>

    <!-- Customers Report -->
    <div v-else-if="activeTab === 'customers' && reportData" class="card overflow-hidden">
      <table v-if="reportData.customers?.length" class="w-full text-left text-sm">
        <thead class="bg-slate-50 text-xs text-slate-500">
          <tr>
            <th class="px-4 py-3">{{ t('customers.name') }}</th>
            <th class="px-4 py-3">{{ t('customers.phone') }}</th>
            <th class="px-4 py-3 text-right">{{ t('customers.totalOrders') }}</th>
            <th class="px-4 py-3 text-right">{{ t('reports.orderValue') }}</th>
            <th class="px-4 py-3 text-right">{{ t('customers.totalDue') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr v-for="c in reportData.customers" :key="c.id">
            <td class="px-4 py-3 font-medium">{{ c.name }}</td>
            <td class="px-4 py-3 font-mono text-xs">{{ c.phone }}</td>
            <td class="px-4 py-3 text-right">{{ c.orderCount }}</td>
            <td class="px-4 py-3 text-right font-medium">{{ formatBDT(c.orderValue) }}</td>
            <td class="px-4 py-3 text-right text-rose-700">{{ formatBDT(c.outstandingDue) }}</td>
          </tr>
        </tbody>
      </table>
      <EmptyState v-else />
    </div>

    <!-- Expenses Report -->
    <div v-else-if="activeTab === 'expenses' && reportData" class="card overflow-hidden">
      <div class="border-b border-slate-200 px-5 py-3.5 text-sm">
        {{ t('expenses.totalExpenses') }}: <span class="font-bold text-rose-700">{{ formatBDT(reportData.totalExpenses) }}</span>
      </div>
      <table v-if="reportData.categories?.length" class="w-full text-left text-sm">
        <thead class="bg-slate-50 text-xs text-slate-500">
          <tr>
            <th class="px-4 py-3">{{ t('expenses.category') }}</th>
            <th class="px-4 py-3 text-right">Entries</th>
            <th class="px-4 py-3 text-right">{{ t('common.amount') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr v-for="cat in reportData.categories" :key="cat.category">
            <td class="px-4 py-3 font-medium">{{ cat.category }}</td>
            <td class="px-4 py-3 text-right">{{ cat.count }}</td>
            <td class="px-4 py-3 text-right font-semibold text-rose-700">{{ formatBDT(cat.totalAmount) }}</td>
          </tr>
        </tbody>
      </table>
      <EmptyState v-else />
    </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { api, getApiErrorMessage } from '@/services/api.js';
import { useAuthStore } from '@/stores/auth.js';
import { useUiStore } from '@/stores/ui.js';
import { useI18n } from '@/i18n/index.js';
import { formatBDT, toInputDate } from '@/composables/useFormat.js';
import LoadingSpinner from '@/components/LoadingSpinner.vue';
import EmptyState from '@/components/EmptyState.vue';
import StatusBadge from '@/components/StatusBadge.vue';

const auth = useAuthStore();
const ui = useUiStore();
const { t } = useI18n();
const reportsAllowed = computed(() => auth.activeShop?.planLimits?.features?.reports !== false);

const tabs = [
  { id: 'sales', labelKey: 'reports.salesTab' },
  { id: 'orders', labelKey: 'reports.ordersTab' },
  { id: 'payments', labelKey: 'reports.paymentsTab' },
  { id: 'products', labelKey: 'reports.productsTab' },
  { id: 'customers', labelKey: 'reports.customersTab' },
  { id: 'expenses', labelKey: 'reports.expensesTab' },
];

const now = new Date();
const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

const activeTab = ref('sales');
const dateFrom = ref(toInputDate(firstOfMonth));
const dateTo = ref(toInputDate(now));
const groupBy = ref('daily');
const loading = ref(true);
const reportData = ref(null);

async function loadReport() {
  loading.value = true;
  try {
    const { data } = await api.get(`/reports/${activeTab.value}`, {
      params: {
        dateFrom: dateFrom.value || undefined,
        dateTo: dateTo.value || undefined,
        groupBy: activeTab.value === 'sales' ? groupBy.value : undefined,
      },
    });
    reportData.value = data.data;
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    loading.value = false;
  }
}

function switchTab(id) {
  activeTab.value = id;
  loadReport();
}

onMounted(() => {
  if (reportsAllowed.value) {
    loadReport();
  } else {
    loading.value = false;
  }
});
</script>
