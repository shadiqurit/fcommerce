<template>
  <div class="space-y-5">
    <!-- Controls (hidden in print) -->
    <div class="no-print card flex flex-wrap items-center justify-between gap-4 p-4">
      <div class="flex flex-wrap items-center gap-3">
        <RouterLink :to="`/orders/${route.params.id}`" class="btn-secondary px-3 py-1.5 text-xs">
          {{ t('common.back') }}
        </RouterLink>

        <!-- Layout Switch -->
        <div class="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-medium">
          <button
            type="button"
            class="rounded-md px-3 py-1.5"
            :class="layout === 'a4' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'"
            @click="layout = 'a4'"
          >
            {{ t('invoice.a4Layout') }}
          </button>
          <button
            type="button"
            class="rounded-md px-3 py-1.5"
            :class="layout === 'thermal' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'"
            @click="layout = 'thermal'"
          >
            {{ t('invoice.thermalLayout') }}
          </button>
        </div>

        <!-- Invoice Language Switch -->
        <div class="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-medium">
          <button
            type="button"
            class="rounded-md px-3 py-1.5"
            :class="invoiceLang === 'en' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'"
            @click="invoiceLang = 'en'"
          >
            English
          </button>
          <button
            type="button"
            class="rounded-md px-3 py-1.5"
            :class="invoiceLang === 'bn' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'"
            @click="invoiceLang = 'bn'"
          >
            বাংলা
          </button>
        </div>
      </div>

      <button type="button" class="btn-primary text-xs" @click="printInvoice">
        {{ t('invoice.printNow') }}
      </button>
    </div>

    <LoadingSpinner v-if="loading" />

    <div v-else-if="invoiceData">
      <InvoiceA4
        v-if="layout === 'a4'"
        :shop="invoiceData.shop"
        :order="invoiceData.order"
        :lang="invoiceLang"
      />
      <InvoiceThermal80mm
        v-else
        :shop="invoiceData.shop"
        :order="invoiceData.order"
        :lang="invoiceLang"
      />
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { api, getApiErrorMessage } from '@/services/api.js';
import { useUiStore } from '@/stores/ui.js';
import { useI18n } from '@/i18n/index.js';
import LoadingSpinner from '@/components/LoadingSpinner.vue';
import InvoiceA4 from '@/components/InvoiceA4.vue';
import InvoiceThermal80mm from '@/components/InvoiceThermal80mm.vue';

const route = useRoute();
const ui = useUiStore();
const { t, locale } = useI18n();

const layout = ref('a4');
const invoiceLang = ref(locale.value);
const loading = ref(true);
const invoiceData = ref(null);

async function loadInvoice() {
  loading.value = true;
  try {
    const { data } = await api.get(`/orders/${route.params.id}/invoice`);
    invoiceData.value = data.data;
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    loading.value = false;
  }
}

function printInvoice() {
  window.print();
}

onMounted(loadInvoice);
</script>
