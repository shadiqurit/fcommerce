<template>
  <div class="print-only-container mx-auto max-w-3xl rounded-xl border border-slate-200 bg-white p-8 text-slate-900 shadow-sm">
    <!-- Header -->
    <div class="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-6">
      <div class="flex items-start gap-4">
        <img
          v-if="shop.logoUrl"
          :src="shop.logoUrl"
          :alt="shop.shopName"
          class="h-14 w-14 rounded-lg border border-slate-200 object-contain"
        />
        <div>
          <h1 class="text-xl font-bold text-slate-900">{{ shop.shopName }}</h1>
          <p v-if="shop.facebookPageName" class="text-xs text-slate-500">FB: {{ shop.facebookPageName }}</p>
          <p v-if="shop.phone" class="mt-1 text-sm text-slate-600">{{ shop.phone }}</p>
          <p v-if="shop.address" class="text-sm text-slate-600">{{ shop.address }}</p>
        </div>
      </div>

      <div class="text-right">
        <h2 class="text-2xl font-bold tracking-wide text-emerald-700">{{ tr('invoice.title') }}</h2>
        <div class="mt-2 space-y-0.5 text-sm text-slate-600">
          <p><span class="font-medium text-slate-800">{{ tr('invoice.invoiceNo') }}:</span> {{ order.invoiceNumber }}</p>
          <p><span class="font-medium text-slate-800">{{ tr('invoice.orderNo') }}:</span> {{ order.orderNumber }}</p>
          <p><span class="font-medium text-slate-800">{{ tr('invoice.date') }}:</span> {{ formatDate(order.orderDate) }}</p>
        </div>
      </div>
    </div>

    <!-- Bill To -->
    <div class="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div>
        <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-500">{{ tr('invoice.billTo') }}</h3>
        <p class="mt-1 font-semibold text-slate-900">{{ order.customer?.name }}</p>
        <p class="text-sm text-slate-700">{{ order.customer?.phone }}</p>
        <p v-if="order.customer?.alternativePhone" class="text-sm text-slate-600">{{ order.customer.alternativePhone }}</p>
        <p v-if="order.customer?.address" class="mt-1 text-sm text-slate-600">{{ order.customer.address }}</p>
        <p v-if="order.customer?.area || order.customer?.district" class="text-sm text-slate-600">
          {{ [order.customer.area, order.customer.district].filter(Boolean).join(', ') }}
        </p>
      </div>
      <div class="sm:text-right">
        <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-500">{{ tr('invoice.paymentMethod') }}</h3>
        <p class="mt-1 text-sm font-medium text-slate-800">
          {{ paymentMethodSummary }}
        </p>
        <p v-if="order.courierName" class="mt-2 text-sm text-slate-600">
          {{ tr('orders.courierName') }}: <span class="font-medium">{{ order.courierName }}</span>
        </p>
        <p v-if="order.trackingId" class="text-sm text-slate-600">
          {{ tr('orders.trackingId') }}: <span class="font-mono font-medium">{{ order.trackingId }}</span>
        </p>
      </div>
    </div>

    <!-- Items Table -->
    <div class="mt-6 overflow-x-auto">
      <table class="w-full border-collapse text-sm">
        <thead>
          <tr class="border-y border-slate-300 bg-slate-50 text-left text-xs uppercase text-slate-600">
            <th class="px-3 py-2.5">#</th>
            <th class="px-3 py-2.5">{{ tr('invoice.item') }}</th>
            <th class="px-3 py-2.5 text-right">{{ tr('invoice.qty') }}</th>
            <th class="px-3 py-2.5 text-right">{{ tr('invoice.rate') }}</th>
            <th class="px-3 py-2.5 text-right">{{ tr('invoice.amount') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-200">
          <tr v-for="(item, idx) in order.items" :key="item.id || idx">
            <td class="px-3 py-2.5 text-slate-500">{{ idx + 1 }}</td>
            <td class="px-3 py-2.5 font-medium text-slate-900">{{ item.productName }}</td>
            <td class="px-3 py-2.5 text-right">{{ item.quantity }}</td>
            <td class="px-3 py-2.5 text-right">{{ formatBDT(item.unitPrice) }}</td>
            <td class="px-3 py-2.5 text-right font-medium">{{ formatBDT(item.totalPrice) }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Totals -->
    <div class="mt-6 flex justify-end">
      <div class="w-full max-w-xs space-y-2 text-sm">
        <div class="flex justify-between text-slate-600">
          <span>{{ tr('invoice.subtotal') }}</span>
          <span>{{ formatBDT(order.subtotal) }}</span>
        </div>
        <div v-if="Number(order.discount) > 0" class="flex justify-between text-slate-600">
          <span>{{ tr('invoice.discount') }}</span>
          <span>-{{ formatBDT(order.discount) }}</span>
        </div>
        <div class="flex justify-between text-slate-600">
          <span>{{ tr('invoice.deliveryCharge') }}</span>
          <span>{{ formatBDT(order.deliveryCharge) }}</span>
        </div>
        <div class="flex justify-between border-t border-slate-300 pt-2 text-base font-bold text-slate-900">
          <span>{{ tr('invoice.grandTotal') }}</span>
          <span>{{ formatBDT(order.totalAmount) }}</span>
        </div>
        <div class="flex justify-between text-emerald-700">
          <span>{{ tr('invoice.paid') }}</span>
          <span class="font-medium">{{ formatBDT(order.paidAmount) }}</span>
        </div>
        <div class="flex justify-between border-t border-slate-200 pt-2 text-base font-bold" :class="Number(order.dueAmount) > 0 ? 'text-rose-700' : 'text-emerald-700'">
          <span>{{ tr('invoice.due') }}</span>
          <span>{{ formatBDT(order.dueAmount) }}</span>
        </div>
      </div>
    </div>

    <!-- Footer -->
    <div class="mt-10 border-t border-slate-200 pt-4 text-center text-xs text-slate-500">
      <p>{{ tr('invoice.thankYou') }}</p>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { translate } from '@/i18n/index.js';
import { formatBDT, formatDate } from '@/composables/useFormat.js';

const props = defineProps({
  shop: { type: Object, required: true },
  order: { type: Object, required: true },
  lang: { type: String, default: 'en' },
});

const tr = (key) => translate(key, null, props.lang);

const paymentMethodSummary = computed(() => {
  const methods = props.order.paymentMethods || [];
  if (!methods.length) return tr('paymentMethods.COD');
  return methods.map((m) => tr(`paymentMethods.${m}`)).join(', ');
});
</script>
