<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="text-xl font-bold text-slate-900">{{ t('customers.detailTitle') }}</h1>
      <div class="flex gap-2">
        <RouterLink to="/customers" class="btn-secondary text-xs">{{ t('common.back') }}</RouterLink>
        <RouterLink v-if="customer" :to="`/customers/${customer.id}/edit`" class="btn-primary text-xs">
          {{ t('common.edit') }}
        </RouterLink>
      </div>
    </div>

    <LoadingSpinner v-if="loading" />

    <template v-else-if="customer">
      <div class="grid grid-cols-1 gap-4 md:grid-cols-4">
        <div class="card p-4 md:col-span-2">
          <div class="flex items-center gap-2">
            <h2 class="text-base font-bold text-slate-900">{{ customer.name }}</h2>
            <span
              v-if="customer.summary?.isRepeatBuyer"
              class="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800"
            >
              Repeat Buyer
            </span>
          </div>
          <p class="mt-1 font-mono text-sm text-slate-700">{{ customer.phone }}</p>
          <p v-if="customer.alternativePhone" class="font-mono text-xs text-slate-500">{{ customer.alternativePhone }}</p>
          <p v-if="customer.address" class="mt-2 text-sm text-slate-600">{{ customer.address }}</p>
          <p v-if="customer.area || customer.district" class="text-xs text-slate-500">
            {{ [customer.area, customer.district].filter(Boolean).join(', ') }}
          </p>
        </div>

        <div class="card p-4">
          <p class="text-xs text-slate-500">{{ t('customers.totalPurchase') }}</p>
          <p class="mt-1 text-xl font-bold text-slate-900">{{ formatBDT(customer.summary?.totalPurchaseAmount) }}</p>
          <p class="mt-1 text-xs text-emerald-700">Paid: {{ formatBDT(customer.summary?.totalPaid) }}</p>
          <p class="text-xs text-slate-500">{{ t('customers.totalOrders') }}: {{ customer.summary?.totalOrders }}</p>
        </div>

        <div class="card p-4">
          <p class="text-xs text-rose-700">{{ t('customers.totalDue') }}</p>
          <p class="mt-1 text-xl font-bold text-rose-700">{{ formatBDT(customer.summary?.totalDue) }}</p>
          <p v-if="customer.summary?.lastOrderDate" class="mt-1 text-xs text-slate-500">
            Last Order: {{ formatDate(customer.summary.lastOrderDate) }}
          </p>
        </div>
      </div>

      <!-- Purchased Items Breakdown -->
      <div v-if="customer.purchasedItems?.length" class="card overflow-hidden">
        <div class="border-b border-slate-200 px-5 py-3.5">
          <h2 class="text-sm font-semibold text-slate-900">Purchased Products Summary</h2>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead class="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th class="px-4 py-2.5">{{ t('orders.product') }}</th>
                <th class="px-4 py-2.5 text-right">{{ t('orders.qty') }}</th>
                <th class="px-4 py-2.5 text-right">{{ t('common.total') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="(item, idx) in customer.purchasedItems" :key="idx">
                <td class="px-4 py-2.5 font-medium text-slate-900">
                  {{ item.productName }}
                  <span v-if="item.variantLabel" class="ml-1 text-xs text-slate-500">({{ item.variantLabel }})</span>
                </td>
                <td class="px-4 py-2.5 text-right">{{ item.totalQuantity }}</td>
                <td class="px-4 py-2.5 text-right font-semibold">{{ formatBDT(item.totalSpent) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Order History -->
      <div class="card overflow-hidden">
        <div class="border-b border-slate-200 px-5 py-4">
          <h2 class="text-sm font-semibold text-slate-900">{{ t('customers.orderHistory') }}</h2>
        </div>
        <div v-if="customer.orders?.length" class="overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead class="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th class="px-4 py-2.5">{{ t('orders.orderNumber') }}</th>
                <th class="px-4 py-2.5">{{ t('common.date') }}</th>
                <th class="px-4 py-2.5 text-right">{{ t('orders.totalAmount') }}</th>
                <th class="px-4 py-2.5 text-right">{{ t('orders.dueAmount') }}</th>
                <th class="px-4 py-2.5">{{ t('orders.orderStatus') }}</th>
                <th class="px-4 py-2.5">{{ t('orders.paymentStatus') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="o in customer.orders" :key="o.id" class="hover:bg-slate-50">
                <td class="px-4 py-3 font-medium">
                  <RouterLink :to="`/orders/${o.id}`" class="text-emerald-700 hover:underline">
                    {{ o.orderNumber }}
                  </RouterLink>
                </td>
                <td class="px-4 py-3 text-slate-600">{{ formatDate(o.orderDate) }}</td>
                <td class="px-4 py-3 text-right font-medium">{{ formatBDT(o.totalAmount) }}</td>
                <td class="px-4 py-3 text-right text-rose-700">{{ formatBDT(o.dueAmount) }}</td>
                <td class="px-4 py-3"><StatusBadge :status="o.orderStatus" /></td>
                <td class="px-4 py-3"><StatusBadge :status="o.paymentStatus" /></td>
              </tr>
            </tbody>
          </table>
        </div>
        <EmptyState v-else />
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api, getApiErrorMessage } from '@/services/api.js';
import { useUiStore } from '@/stores/ui.js';
import { useI18n } from '@/i18n/index.js';
import { formatBDT, formatDate } from '@/composables/useFormat.js';
import LoadingSpinner from '@/components/LoadingSpinner.vue';
import EmptyState from '@/components/EmptyState.vue';
import StatusBadge from '@/components/StatusBadge.vue';

const route = useRoute();
const router = useRouter();
const ui = useUiStore();
const { t } = useI18n();

const customer = ref(null);
const loading = ref(true);

async function load() {
  loading.value = true;
  try {
    const { data } = await api.get(`/customers/${route.params.id}`);
    customer.value = data.data;
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
    router.push('/customers');
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>
