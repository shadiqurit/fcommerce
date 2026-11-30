<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-xl font-bold text-slate-900">{{ t('dashboard.title') }}</h1>
        <p class="text-sm text-slate-500">{{ t('dashboard.subtitle') }}</p>
      </div>
      <RouterLink to="/orders/new" class="btn-primary">
        {{ t('dashboard.newOrder') }}
      </RouterLink>
    </div>

    <LoadingSpinner v-if="loading" />

    <template v-else-if="summary">
      <!-- Primary Financial Cards (Distinguishing Order Value vs Collected vs Due) -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div class="card p-4">
          <p class="text-xs font-medium text-slate-500">{{ t('dashboard.todayOrderValue') }}</p>
          <p class="mt-2 text-2xl font-bold text-slate-900">{{ formatBDT(summary.financials.todayOrderValue) }}</p>
          <p class="mt-1 text-xs text-slate-500">
            {{ t('dashboard.todayOrders') }}: <span class="font-semibold text-slate-700">{{ summary.counts.todayOrders }}</span>
          </p>
        </div>

        <div class="card p-4">
          <p class="text-xs font-medium text-slate-500">{{ t('dashboard.monthlyOrderValue') }}</p>
          <p class="mt-2 text-2xl font-bold text-slate-900">{{ formatBDT(summary.financials.monthlyOrderValue) }}</p>
          <p class="mt-1 text-xs text-slate-500">
            {{ t('dashboard.totalOrderValue') }}: {{ formatBDT(summary.financials.totalOrderValue) }}
          </p>
        </div>

        <div class="card p-4">
          <p class="text-xs font-medium text-emerald-700">{{ t('dashboard.collectedPayments') }}</p>
          <p class="mt-2 text-2xl font-bold text-emerald-700">{{ formatBDT(summary.financials.totalCollectedPayments) }}</p>
          <p class="mt-1 text-xs text-slate-500">
            {{ t('dashboard.monthlyCollected') }}: {{ formatBDT(summary.financials.monthlyCollectedPayments) }}
          </p>
        </div>

        <div class="card p-4">
          <p class="text-xs font-medium text-rose-700">{{ t('dashboard.outstandingDue') }}</p>
          <p class="mt-2 text-2xl font-bold text-rose-700">{{ formatBDT(summary.financials.totalOutstandingDue) }}</p>
          <p class="mt-1 text-xs text-slate-500">
            {{ t('dashboard.monthlyExpenses') }}: {{ formatBDT(summary.financials.monthlyExpenses) }}
          </p>
        </div>
      </div>

      <!-- Operational Counts -->
      <div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <div class="card p-4">
          <p class="text-xs text-slate-500">{{ t('dashboard.totalOrders') }}</p>
          <p class="mt-1 text-xl font-bold text-slate-900">{{ summary.counts.totalOrders }}</p>
        </div>
        <div class="card p-4">
          <p class="text-xs text-amber-700">{{ t('dashboard.pendingOrders') }}</p>
          <p class="mt-1 text-xl font-bold text-amber-700">{{ summary.counts.pendingOrders }}</p>
        </div>
        <div class="card p-4">
          <p class="text-xs text-emerald-700">{{ t('dashboard.deliveredOrders') }}</p>
          <p class="mt-1 text-xl font-bold text-emerald-700">{{ summary.counts.deliveredOrders }}</p>
        </div>
        <div class="card p-4">
          <p class="text-xs text-rose-700">{{ t('dashboard.cancelledOrders') }}</p>
          <p class="mt-1 text-xl font-bold text-rose-700">{{ summary.counts.cancelledOrders }}</p>
        </div>
        <div class="card p-4">
          <p class="text-xs text-orange-700">{{ t('dashboard.lowStockProducts') }}</p>
          <p class="mt-1 text-xl font-bold text-orange-700">{{ summary.counts.lowStockProducts }}</p>
        </div>
      </div>

      <!-- Sales Chart -->
      <div class="card p-5">
        <h2 class="text-sm font-semibold text-slate-900">{{ t('dashboard.salesChartTitle') }}</h2>
        <div class="mt-4 h-64">
          <Bar v-if="chartData" :data="chartData" :options="chartOptions" />
        </div>
      </div>

      <!-- Bottom Split: Recent Orders & Low Stock Alerts -->
      <div class="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div class="card lg:col-span-2">
          <div class="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 class="text-sm font-semibold text-slate-900">{{ t('dashboard.recentOrders') }}</h2>
            <RouterLink to="/orders" class="text-xs font-medium text-emerald-700 hover:underline">
              {{ t('dashboard.viewAll') }}
            </RouterLink>
          </div>
          <div v-if="summary.recentOrders.length" class="overflow-x-auto">
            <table class="w-full text-left text-sm">
              <thead class="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th class="px-4 py-2.5">{{ t('orders.orderNumber') }}</th>
                  <th class="px-4 py-2.5">{{ t('orders.customer') }}</th>
                  <th class="px-4 py-2.5 text-right">{{ t('orders.totalAmount') }}</th>
                  <th class="px-4 py-2.5">{{ t('common.status') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                <tr v-for="order in summary.recentOrders" :key="order.id" class="hover:bg-slate-50">
                  <td class="px-4 py-3 font-medium">
                    <RouterLink :to="`/orders/${order.id}`" class="text-emerald-700 hover:underline">
                      {{ order.orderNumber }}
                    </RouterLink>
                  </td>
                  <td class="px-4 py-3">
                    <p class="font-medium text-slate-900">{{ order.customer?.name }}</p>
                    <p class="text-xs text-slate-500">{{ order.customer?.phone }}</p>
                  </td>
                  <td class="px-4 py-3 text-right font-medium">{{ formatBDT(order.totalAmount) }}</td>
                  <td class="px-4 py-3">
                    <StatusBadge :status="order.orderStatus" />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <EmptyState v-else />
        </div>

        <div class="card">
          <div class="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 class="text-sm font-semibold text-slate-900">{{ t('dashboard.lowStockAlerts') }}</h2>
            <RouterLink to="/inventory" class="text-xs font-medium text-emerald-700 hover:underline">
              {{ t('dashboard.viewAll') }}
            </RouterLink>
          </div>
          <ul v-if="summary.lowStockProducts.length" class="divide-y divide-slate-100">
            <li
              v-for="prod in summary.lowStockProducts"
              :key="prod.id"
              class="flex items-center justify-between px-5 py-3 text-sm"
            >
              <div class="min-w-0">
                <p class="truncate font-medium text-slate-900">{{ prod.productName }}</p>
                <p v-if="prod.sku" class="text-xs text-slate-500">{{ prod.sku }}</p>
              </div>
              <span
                class="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                :class="prod.stockQuantity <= 0 ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'"
              >
                {{ prod.stockQuantity }}
              </span>
            </li>
          </ul>
          <EmptyState v-else />
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { Bar } from 'vue-chartjs';
import {
  Chart as ChartJS,
  Title,
  Tooltip,
  Legend,
  BarElement,
  CategoryScale,
  LinearScale,
} from 'chart.js';
import { api, getApiErrorMessage } from '@/services/api.js';
import { useUiStore } from '@/stores/ui.js';
import { useI18n } from '@/i18n/index.js';
import { formatBDT } from '@/composables/useFormat.js';
import LoadingSpinner from '@/components/LoadingSpinner.vue';
import EmptyState from '@/components/EmptyState.vue';
import StatusBadge from '@/components/StatusBadge.vue';

ChartJS.register(Title, Tooltip, Legend, BarElement, CategoryScale, LinearScale);

const ui = useUiStore();
const { t } = useI18n();

const loading = ref(true);
const summary = ref(null);
const chartSeries = ref([]);

const chartData = computed(() => {
  if (!chartSeries.value.length) return null;
  return {
    labels: chartSeries.value.map((d) => d.date.slice(5)),
    datasets: [
      {
        label: t('reports.orderValue'),
        data: chartSeries.value.map((d) => Number(d.orderValue)),
        backgroundColor: '#0f766e',
        borderRadius: 4,
      },
      {
        label: t('reports.collectedPayments'),
        data: chartSeries.value.map((d) => Number(d.collectedPayments)),
        backgroundColor: '#34d399',
        borderRadius: 4,
      },
    ],
  };
});

const chartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { position: 'top' },
  },
  scales: {
    y: { beginAtZero: true },
  },
};

async function loadDashboard() {
  loading.value = true;
  try {
    const [sumRes, chartRes] = await Promise.all([
      api.get('/dashboard/summary'),
      api.get('/dashboard/sales-chart?days=14'),
    ]);
    summary.value = sumRes.data.data;
    chartSeries.value = chartRes.data.data || [];
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    loading.value = false;
  }
}

onMounted(loadDashboard);
</script>
