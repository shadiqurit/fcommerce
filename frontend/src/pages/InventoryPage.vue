<template>
  <div class="space-y-5">
    <div>
      <h1 class="text-xl font-bold text-slate-900">{{ t('inventory.title') }}</h1>
      <p class="text-sm text-slate-500">{{ t('inventory.subtitle') }}</p>
    </div>

    <LoadingSpinner v-if="loading" />

    <template v-else-if="summary">
      <!-- Summary Cards -->
      <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div class="card p-4">
          <p class="text-xs text-slate-500">{{ t('inventory.totalProducts') }}</p>
          <p class="mt-1 text-2xl font-bold text-slate-900">{{ summary.totalProducts }}</p>
        </div>
        <div class="card p-4">
          <p class="text-xs text-slate-500">{{ t('inventory.totalUnits') }}</p>
          <p class="mt-1 text-2xl font-bold text-slate-900">{{ summary.totalUnits }}</p>
        </div>
        <div class="card p-4">
          <p class="text-xs text-amber-700">{{ t('inventory.lowStockCount') }}</p>
          <p class="mt-1 text-2xl font-bold text-amber-700">{{ summary.lowStockCount }}</p>
        </div>
        <div class="card p-4">
          <p class="text-xs text-rose-700">{{ t('inventory.outOfStockCount') }}</p>
          <p class="mt-1 text-2xl font-bold text-rose-700">{{ summary.outOfStockCount }}</p>
        </div>
      </div>

      <!-- Stock Adjustment Form -->
      <div class="card p-5">
        <h2 class="text-sm font-semibold text-slate-900">{{ t('inventory.adjustStock') }}</h2>
        <form class="mt-4 grid grid-cols-1 gap-3 md:grid-cols-5 md:items-end" @submit.prevent="handleAdjust">
          <div class="md:col-span-2">
            <label class="label-text">{{ t('orders.product') }} *</label>
            <select v-model="adjForm.productId" required class="input-field">
              <option value="">Select product...</option>
              <option v-for="p in products" :key="p.id" :value="String(p.id)">
                {{ p.productName }} (Stock: {{ p.stockQuantity }})
              </option>
            </select>
          </div>
          <div>
            <label class="label-text">{{ t('inventory.movementType') }}</label>
            <select v-model="adjForm.movementType" class="input-field">
              <option value="RESTOCK">{{ t('inventory.RESTOCK') }}</option>
              <option value="PURCHASE">{{ t('inventory.PURCHASE') }}</option>
              <option value="ADJUSTMENT">{{ t('inventory.ADJUSTMENT') }}</option>
              <option value="SALE_RETURN">{{ t('inventory.SALE_RETURN') }}</option>
            </select>
          </div>
          <div>
            <label class="label-text">{{ t('inventory.quantity') }} *</label>
            <input v-model.number="adjForm.quantity" type="number" required class="input-field" placeholder="+10 or -2" />
          </div>
          <div>
            <button type="submit" class="btn-primary w-full" :disabled="adjusting">
              {{ adjusting ? t('common.saving') : t('common.save') }}
            </button>
          </div>
          <div class="md:col-span-5">
            <input v-model="adjForm.note" type="text" class="input-field" :placeholder="t('common.note')" />
          </div>
        </form>
      </div>

      <!-- Movement History -->
      <div class="card overflow-hidden">
        <div class="border-b border-slate-200 px-5 py-3.5">
          <h2 class="text-sm font-semibold text-slate-900">{{ t('inventory.movementsHistory') }}</h2>
        </div>
        <div v-if="movements.length" class="overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead class="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th class="px-4 py-2.5">{{ t('common.date') }}</th>
                <th class="px-4 py-2.5">{{ t('orders.product') }}</th>
                <th class="px-4 py-2.5">{{ t('inventory.movementType') }}</th>
                <th class="px-4 py-2.5 text-right">{{ t('orders.qty') }}</th>
                <th class="px-4 py-2.5">{{ t('common.note') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="m in movements" :key="m.id">
                <td class="px-4 py-3 text-xs text-slate-600">{{ formatDate(m.createdAt, true) }}</td>
                <td class="px-4 py-3 font-medium text-slate-900">{{ m.product?.productName }}</td>
                <td class="px-4 py-3 text-xs font-medium">{{ t(`inventory.${m.movementType}`) }}</td>
                <td
                  class="px-4 py-3 text-right font-semibold"
                  :class="m.quantity > 0 ? 'text-emerald-700' : 'text-rose-700'"
                >
                  {{ m.quantity > 0 ? `+${m.quantity}` : m.quantity }}
                </td>
                <td class="px-4 py-3 text-xs text-slate-600">{{ m.note || '—' }}</td>
              </tr>
            </tbody>
          </table>
          <PaginationBar :meta="movMeta" @change="fetchMovements" />
        </div>
        <EmptyState v-else />
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue';
import { api, getApiErrorMessage } from '@/services/api.js';
import { useUiStore } from '@/stores/ui.js';
import { useI18n } from '@/i18n/index.js';
import { formatDate } from '@/composables/useFormat.js';
import LoadingSpinner from '@/components/LoadingSpinner.vue';
import EmptyState from '@/components/EmptyState.vue';
import PaginationBar from '@/components/PaginationBar.vue';

const ui = useUiStore();
const { t } = useI18n();

const loading = ref(true);
const adjusting = ref(false);
const summary = ref(null);
const products = ref([]);
const movements = ref([]);
const movMeta = ref(null);

const adjForm = reactive({
  productId: '',
  movementType: 'RESTOCK',
  quantity: 1,
  note: '',
});

async function fetchSummary() {
  const { data } = await api.get('/inventory');
  summary.value = data.data.summary;
  products.value = data.data.products || [];
}

async function fetchMovements(page = 1) {
  const { data } = await api.get('/inventory/movements', { params: { page } });
  movements.value = data.data || [];
  movMeta.value = data.meta || null;
}

async function loadAll() {
  loading.value = true;
  try {
    await Promise.all([fetchSummary(), fetchMovements(1)]);
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    loading.value = false;
  }
}

async function handleAdjust() {
  adjusting.value = true;
  try {
    await api.post('/inventory/adjustments', adjForm);
    ui.notify('Stock updated');
    adjForm.quantity = 1;
    adjForm.note = '';
    await Promise.all([fetchSummary(), fetchMovements(1)]);
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    adjusting.value = false;
  }
}

onMounted(loadAll);
</script>
