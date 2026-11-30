<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-xl font-bold text-slate-900">
          {{ order ? `${order.orderNumber} — ${order.invoiceNumber}` : t('orders.detailTitle') }}
        </h1>
        <p v-if="order" class="text-xs text-slate-500">{{ formatDate(order.orderDate, true) }}</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <RouterLink to="/orders" class="btn-secondary text-xs">{{ t('common.back') }}</RouterLink>
        <RouterLink v-if="order" :to="`/orders/${order.id}/edit`" class="btn-secondary text-xs">
          {{ t('common.edit') }}
        </RouterLink>
        <RouterLink v-if="order" :to="`/orders/${order.id}/invoice`" class="btn-primary text-xs">
          {{ t('orders.printInvoice') }}
        </RouterLink>
      </div>
    </div>

    <LoadingSpinner v-if="loading" />

    <div v-else-if="order" class="grid grid-cols-1 gap-5 lg:grid-cols-3">
      <!-- Left 2 cols: Items & Payments -->
      <div class="space-y-5 lg:col-span-2">
        <!-- Customer & Status Badges -->
        <div class="card flex flex-wrap items-start justify-between gap-4 p-5">
          <div>
            <p class="text-xs font-medium uppercase text-slate-500">{{ t('orders.customer') }}</p>
            <RouterLink :to="`/customers/${order.customer.id}`" class="mt-1 block text-base font-bold text-emerald-700 hover:underline">
              {{ order.customer.name }}
            </RouterLink>
            <p class="font-mono text-sm text-slate-700">{{ order.customer.phone }}</p>
            <p v-if="order.customer.address" class="mt-1 text-sm text-slate-600">{{ order.customer.address }}</p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <StatusBadge :status="order.orderStatus" />
            <StatusBadge :status="order.paymentStatus" />
            <span
              class="rounded-full px-2.5 py-0.5 text-xs font-medium"
              :class="order.stockDeducted ? 'bg-teal-100 text-teal-800' : 'bg-slate-100 text-slate-600'"
            >
              {{ order.stockDeducted ? t('orders.stockDeducted') : t('orders.stockNotDeducted') }}
            </span>
          </div>
        </div>

        <!-- Items -->
        <div class="card overflow-hidden">
          <div class="border-b border-slate-200 px-5 py-3.5">
            <h2 class="text-sm font-semibold text-slate-900">{{ t('orders.items') }}</h2>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-sm">
              <thead class="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th class="px-4 py-2.5">{{ t('orders.product') }}</th>
                  <th class="px-4 py-2.5 text-right">{{ t('orders.qty') }}</th>
                  <th class="px-4 py-2.5 text-right">{{ t('orders.unitPrice') }}</th>
                  <th class="px-4 py-2.5 text-right">{{ t('orders.lineTotal') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                <tr v-for="item in order.items" :key="item.id">
                  <td class="px-4 py-3 font-medium text-slate-900">
                    {{ item.productName }}
                    <span v-if="item.variantLabel" class="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
                      {{ item.variantLabel }}
                    </span>
                  </td>
                  <td class="px-4 py-3 text-right">{{ item.quantity }}</td>
                  <td class="px-4 py-3 text-right">{{ formatBDT(item.unitPrice) }}</td>
                  <td class="px-4 py-3 text-right font-semibold">{{ formatBDT(item.totalPrice) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="border-t border-slate-200 bg-slate-50/70 p-5">
            <div class="ml-auto max-w-xs space-y-1.5 text-sm">
              <div class="flex justify-between text-slate-600">
                <span>{{ t('orders.subtotal') }}</span>
                <span>{{ formatBDT(order.subtotal) }}</span>
              </div>
              <div class="flex justify-between text-slate-600">
                <span>{{ t('orders.discount') }}</span>
                <span>-{{ formatBDT(order.discount) }}</span>
              </div>
              <div class="flex justify-between text-slate-600">
                <span>{{ t('orders.deliveryCharge') }}</span>
                <span>{{ formatBDT(order.deliveryCharge) }}</span>
              </div>
              <div class="flex justify-between border-t border-slate-300 pt-2 text-base font-bold text-slate-900">
                <span>{{ t('orders.totalAmount') }}</span>
                <span>{{ formatBDT(order.totalAmount) }}</span>
              </div>
              <div class="flex justify-between text-emerald-700">
                <span>{{ t('orders.paidAmount') }}</span>
                <span class="font-semibold">{{ formatBDT(order.advanceAmount) }}</span>
              </div>
              <div class="flex justify-between text-base font-bold" :class="Number(order.dueAmount) > 0 ? 'text-rose-700' : 'text-emerald-700'">
                <span>{{ t('orders.dueAmount') }}</span>
                <span>{{ formatBDT(order.dueAmount) }}</span>
              </div>
              <div class="mt-2 flex justify-between border-t border-dashed border-slate-300 pt-2 text-xs text-slate-600">
                <span>Product Cost</span>
                <span>{{ formatBDT(order.totalCost) }}</span>
              </div>
              <div class="flex justify-between text-xs font-semibold" :class="Number(order.grossProfit) >= 0 ? 'text-emerald-700' : 'text-rose-700'">
                <span>Estimated Gross Profit</span>
                <span>{{ formatBDT(order.grossProfit) }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Order Status History & Activity Timeline -->
        <div class="card p-5">
          <h2 class="text-sm font-semibold text-slate-900">Order Activity Timeline</h2>
          <ol v-if="order.statusHistory?.length" class="mt-4 space-y-3 border-l-2 border-emerald-200 pl-4">
            <li v-for="ev in order.statusHistory" :key="ev.id" class="relative">
              <span class="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-emerald-600"></span>
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-xs font-semibold text-slate-900">{{ ev.eventType.replace(/_/g, ' ') }}</span>
                <span class="text-[11px] text-slate-500">{{ formatDate(ev.createdAt, true) }}</span>
              </div>
              <p v-if="ev.note" class="mt-0.5 text-xs text-slate-600">{{ ev.note }}</p>
              <p v-if="ev.user?.name" class="text-[11px] text-slate-400">By {{ ev.user.name }}</p>
            </li>
          </ol>
          <p v-else class="mt-3 text-xs text-slate-500">No timeline events yet.</p>
        </div>

        <!-- Payment History -->
        <div class="card overflow-hidden">
          <div class="border-b border-slate-200 px-5 py-3.5">
            <h2 class="text-sm font-semibold text-slate-900">{{ t('payments.title') }}</h2>
          </div>
          <div v-if="order.payments?.length" class="overflow-x-auto">
            <table class="w-full text-left text-sm">
              <thead class="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th class="px-4 py-2.5">{{ t('payments.paymentDate') }}</th>
                  <th class="px-4 py-2.5">{{ t('payments.method') }}</th>
                  <th class="px-4 py-2.5">{{ t('payments.transactionId') }}</th>
                  <th class="px-4 py-2.5 text-right">{{ t('common.amount') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                <tr v-for="p in order.payments" :key="p.id">
                  <td class="px-4 py-3 text-xs text-slate-600">{{ formatDate(p.paymentDate, true) }}</td>
                  <td class="px-4 py-3 font-medium">{{ t(`paymentMethods.${p.paymentMethod}`) }}</td>
                  <td class="px-4 py-3 font-mono text-xs text-slate-600">{{ p.transactionId || '—' }}</td>
                  <td class="px-4 py-3 text-right font-semibold text-emerald-700">{{ formatBDT(p.amount) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <EmptyState v-else />
        </div>
      </div>

      <!-- Right col: Status & Courier + Record Payment -->
      <div class="space-y-5">
        <!-- Update Status & Courier -->
        <div class="card p-5">
          <h2 class="text-sm font-semibold text-slate-900">{{ t('orders.updateStatus') }}</h2>
          <form class="mt-4 space-y-3" @submit.prevent="handleUpdateStatus">
            <div>
              <label class="label-text">{{ t('orders.orderStatus') }}</label>
              <select v-model="statusForm.orderStatus" class="input-field">
                <option v-for="s in orderStatuses" :key="s" :value="s">{{ t(`statuses.${s}`) }}</option>
              </select>
            </div>
            <div>
              <label class="label-text">{{ t('orders.courierName') }}</label>
              <input v-model="statusForm.courierName" type="text" class="input-field" placeholder="Steadfast / Pathao / RedX" />
            </div>
            <div>
              <label class="label-text">{{ t('orders.trackingId') }}</label>
              <input v-model="statusForm.trackingId" type="text" class="input-field" />
            </div>
            <div>
              <label class="label-text">{{ t('orders.deliveryStatus') }}</label>
              <input v-model="statusForm.deliveryStatus" type="text" class="input-field" placeholder="In Transit / Picked Up" />
            </div>
            <div>
              <label class="label-text">{{ t('orders.deliveryNotes') }}</label>
              <textarea v-model="statusForm.deliveryNotes" rows="2" class="input-field"></textarea>
            </div>
            <button type="submit" class="btn-primary w-full" :disabled="updatingStatus">
              {{ updatingStatus ? t('common.saving') : t('orders.updateStatus') }}
            </button>
          </form>
        </div>

        <!-- Record Payment -->
        <div v-if="Number(order.dueAmount) > 0 && !['CANCELLED', 'RETURNED'].includes(order.orderStatus)" class="card p-5">
          <h2 class="text-sm font-semibold text-slate-900">{{ t('orders.recordPayment') }}</h2>
          <p class="mt-1 text-xs text-slate-500">
            {{ t('orders.dueAmount') }}: <span class="font-bold text-rose-700">{{ formatBDT(order.dueAmount) }}</span>
          </p>
          <form class="mt-4 space-y-3" @submit.prevent="handleAddPayment">
            <div>
              <label class="label-text">{{ t('common.amount') }} (৳) *</label>
              <input
                v-model="paymentForm.amount"
                type="number"
                step="0.01"
                min="0.01"
                :max="Number(order.dueAmount)"
                required
                class="input-field"
              />
            </div>
            <div>
              <label class="label-text">{{ t('orders.paymentMethod') }}</label>
              <select v-model="paymentForm.paymentMethod" class="input-field">
                <option v-for="m in paymentMethods" :key="m" :value="m">{{ t(`paymentMethods.${m}`) }}</option>
              </select>
            </div>
            <div>
              <label class="label-text">{{ t('orders.transactionId') }}</label>
              <input v-model="paymentForm.transactionId" type="text" class="input-field" />
            </div>
            <div>
              <label class="label-text">{{ t('common.note') }}</label>
              <input v-model="paymentForm.note" type="text" class="input-field" />
            </div>
            <button type="submit" class="btn-primary w-full" :disabled="recordingPayment">
              {{ recordingPayment ? t('common.saving') : t('orders.recordPayment') }}
            </button>
          </form>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue';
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

const orderStatuses = ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'RETURNED'];
const paymentMethods = ['CASH', 'BKASH', 'NAGAD', 'ROCKET', 'BANK', 'COD', 'OTHER'];

const order = ref(null);
const loading = ref(true);
const updatingStatus = ref(false);
const recordingPayment = ref(false);

const statusForm = reactive({
  orderStatus: 'PENDING',
  courierName: '',
  trackingId: '',
  deliveryStatus: '',
  deliveryNotes: '',
});

const paymentForm = reactive({
  amount: '',
  paymentMethod: 'BKASH',
  transactionId: '',
  note: '',
});

async function loadOrder() {
  loading.value = true;
  try {
    const { data } = await api.get(`/orders/${route.params.id}`);
    order.value = data.data;
    statusForm.orderStatus = order.value.orderStatus;
    statusForm.courierName = order.value.courierName || '';
    statusForm.trackingId = order.value.trackingId || '';
    statusForm.deliveryStatus = order.value.deliveryStatus || '';
    statusForm.deliveryNotes = order.value.deliveryNotes || '';
    paymentForm.amount = order.value.dueAmount;
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
    router.push('/orders');
  } finally {
    loading.value = false;
  }
}

async function handleUpdateStatus() {
  updatingStatus.value = true;
  try {
    await api.patch(`/orders/${route.params.id}/status`, statusForm);
    ui.notify('Order status updated');
    await loadOrder();
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    updatingStatus.value = false;
  }
}

async function handleAddPayment() {
  recordingPayment.value = true;
  try {
    await api.post(`/orders/${route.params.id}/payments`, {
      amount: Number(paymentForm.amount).toFixed(2),
      paymentMethod: paymentForm.paymentMethod,
      transactionId: paymentForm.transactionId || null,
      note: paymentForm.note || null,
    });
    ui.notify('Payment recorded');
    paymentForm.transactionId = '';
    paymentForm.note = '';
    await loadOrder();
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    recordingPayment.value = false;
  }
}

onMounted(loadOrder);
</script>
