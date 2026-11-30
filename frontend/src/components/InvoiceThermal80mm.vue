<template>
  <div class="invoice-thermal-80mm print-only-container mx-auto w-[320px] rounded-lg border border-slate-300 bg-white p-4 font-mono text-xs text-slate-900 shadow-sm">
    <div class="border-b border-dashed border-slate-400 pb-3 text-center">
      <h1 class="text-base font-bold">{{ shop.shopName }}</h1>
      <p v-if="shop.phone">{{ shop.phone }}</p>
      <p v-if="shop.address" class="text-[11px]">{{ shop.address }}</p>
      <p class="mt-1 font-bold tracking-wider">{{ tr('invoice.receipt') }}</p>
    </div>

    <div class="border-b border-dashed border-slate-400 py-2 space-y-0.5">
      <div class="flex justify-between">
        <span>{{ tr('invoice.invoiceNo') }}:</span>
        <span class="font-semibold">{{ order.invoiceNumber }}</span>
      </div>
      <div class="flex justify-between">
        <span>{{ tr('invoice.orderNo') }}:</span>
        <span>{{ order.orderNumber }}</span>
      </div>
      <div class="flex justify-between">
        <span>{{ tr('invoice.date') }}:</span>
        <span>{{ formatDate(order.orderDate) }}</span>
      </div>
    </div>

    <div class="border-b border-dashed border-slate-400 py-2">
      <p class="font-semibold">{{ order.customer?.name }}</p>
      <p>{{ order.customer?.phone }}</p>
      <p v-if="order.customer?.address">{{ order.customer.address }}</p>
    </div>

    <div class="border-b border-dashed border-slate-400 py-2">
      <div class="mb-1 flex justify-between font-bold">
        <span>{{ tr('invoice.item') }}</span>
        <span>{{ tr('invoice.amount') }}</span>
      </div>
      <div v-for="(item, idx) in order.items" :key="item.id || idx" class="mb-1.5">
        <div class="font-medium">{{ item.productName }}</div>
        <div class="flex justify-between text-[11px] text-slate-700">
          <span>{{ item.quantity }} x {{ formatBDT(item.unitPrice) }}</span>
          <span>{{ formatBDT(item.totalPrice) }}</span>
        </div>
      </div>
    </div>

    <div class="border-b border-dashed border-slate-400 py-2 space-y-1">
      <div class="flex justify-between">
        <span>{{ tr('invoice.subtotal') }}</span>
        <span>{{ formatBDT(order.subtotal) }}</span>
      </div>
      <div v-if="Number(order.discount) > 0" class="flex justify-between">
        <span>{{ tr('invoice.discount') }}</span>
        <span>-{{ formatBDT(order.discount) }}</span>
      </div>
      <div class="flex justify-between">
        <span>{{ tr('invoice.deliveryCharge') }}</span>
        <span>{{ formatBDT(order.deliveryCharge) }}</span>
      </div>
      <div class="flex justify-between pt-1 text-sm font-bold">
        <span>{{ tr('invoice.grandTotal') }}</span>
        <span>{{ formatBDT(order.totalAmount) }}</span>
      </div>
      <div class="flex justify-between">
        <span>{{ tr('invoice.paid') }}</span>
        <span>{{ formatBDT(order.paidAmount) }}</span>
      </div>
      <div class="flex justify-between font-bold">
        <span>{{ tr('invoice.due') }}</span>
        <span>{{ formatBDT(order.dueAmount) }}</span>
      </div>
    </div>

    <div class="pt-3 text-center text-[11px]">
      <p>{{ tr('invoice.paymentMethod') }}: {{ paymentMethodSummary }}</p>
      <p class="mt-2 font-medium">{{ tr('invoice.thankYou') }}</p>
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
