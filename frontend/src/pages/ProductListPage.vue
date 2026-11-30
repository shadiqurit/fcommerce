<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="text-xl font-bold text-slate-900">{{ t('products.title') }}</h1>
      <RouterLink to="/products/new" class="btn-primary">{{ t('products.addTitle') }}</RouterLink>
    </div>

    <div class="card p-4">
      <div class="flex flex-wrap items-center gap-3">
        <input
          v-model="search"
          type="text"
          class="input-field max-w-sm"
          :placeholder="t('products.searchPlaceholder')"
          @keyup.enter="fetchProducts(1)"
        />
        <label class="flex items-center gap-2 text-xs text-slate-600">
          <input v-model="includeArchived" type="checkbox" class="rounded border-slate-300" @change="fetchProducts(1)" />
          <span>{{ t('products.showArchived') }}</span>
        </label>
        <button type="button" class="btn-secondary text-xs" @click="fetchProducts(1)">
          {{ t('common.search') }}
        </button>
      </div>
    </div>

    <div class="card overflow-hidden">
      <LoadingSpinner v-if="loading" />
      <template v-else-if="products.length">
        <!-- Mobile Cards -->
        <div class="divide-y divide-slate-200 md:hidden">
          <div v-for="p in products" :key="p.id" class="space-y-2 p-4">
            <div class="flex items-start justify-between gap-2">
              <div>
                <p class="font-semibold text-slate-900">{{ p.productName }}</p>
                <p v-if="p.sku" class="font-mono text-xs text-slate-500">{{ p.sku }}</p>
              </div>
              <span
                class="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                :class="
                  p.stockQuantity <= 0
                    ? 'bg-rose-100 text-rose-800'
                    : p.stockQuantity <= lowThreshold
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-800'
                "
              >
                {{ t('products.stockQuantity') }}: {{ p.stockQuantity }}
              </span>
            </div>
            <div class="flex items-center justify-between text-sm">
              <span class="font-semibold text-slate-900">{{ formatBDT(p.price) }}</span>
              <div class="inline-flex gap-3 text-xs font-medium">
                <RouterLink :to="`/products/${p.id}/edit`" class="text-emerald-700 hover:underline">{{ t('common.edit') }}</RouterLink>
                <button v-if="p.isActive" type="button" class="text-rose-600 hover:underline" @click="handleArchive(p)">
                  {{ t('common.archive') }}
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Desktop Table -->
        <div class="hidden overflow-x-auto md:block">
          <table class="w-full text-left text-sm">
            <thead class="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
              <tr>
                <th class="px-4 py-3">{{ t('products.productName') }}</th>
                <th class="px-4 py-3">{{ t('products.sku') }}</th>
                <th class="px-4 py-3 text-right">{{ t('products.price') }}</th>
                <th class="px-4 py-3 text-right">{{ t('products.purchasePrice') }}</th>
                <th class="px-4 py-3 text-right">{{ t('products.stockQuantity') }}</th>
                <th class="px-4 py-3 text-right">{{ t('common.actions') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="p in products" :key="p.id" class="hover:bg-slate-50">
                <td class="px-4 py-3">
                  <p class="font-medium text-slate-900">{{ p.productName }}</p>
                  <span v-if="!p.isActive" class="text-xs text-slate-400">{{ t('products.archived') }}</span>
                </td>
                <td class="px-4 py-3 font-mono text-xs text-slate-600">{{ p.sku || '—' }}</td>
                <td class="px-4 py-3 text-right font-medium">{{ formatBDT(p.price) }}</td>
                <td class="px-4 py-3 text-right text-slate-600">
                  {{ p.purchasePrice ? formatBDT(p.purchasePrice) : '—' }}
                </td>
                <td class="px-4 py-3 text-right">
                  <span
                    class="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                    :class="
                      p.stockQuantity <= 0
                        ? 'bg-rose-100 text-rose-800'
                        : p.stockQuantity <= lowThreshold
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                    "
                  >
                    {{ p.stockQuantity }}
                  </span>
                </td>
                <td class="px-4 py-3 text-right">
                  <div class="inline-flex gap-2">
                    <RouterLink :to="`/products/${p.id}/edit`" class="text-xs font-medium text-emerald-700 hover:underline">
                      {{ t('common.edit') }}
                    </RouterLink>
                    <button
                      v-if="p.isActive"
                      type="button"
                      class="text-xs font-medium text-rose-600 hover:underline"
                      @click="handleArchive(p)"
                    >
                      {{ t('common.archive') }}
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <PaginationBar :meta="meta" @change="fetchProducts" />
      </template>
      <EmptyState v-else />
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { api, getApiErrorMessage } from '@/services/api.js';
import { useAuthStore } from '@/stores/auth.js';
import { useUiStore } from '@/stores/ui.js';
import { useI18n } from '@/i18n/index.js';
import { formatBDT } from '@/composables/useFormat.js';
import LoadingSpinner from '@/components/LoadingSpinner.vue';
import EmptyState from '@/components/EmptyState.vue';
import PaginationBar from '@/components/PaginationBar.vue';

const auth = useAuthStore();
const ui = useUiStore();
const { t } = useI18n();

const products = ref([]);
const meta = ref(null);
const loading = ref(true);
const search = ref('');
const includeArchived = ref(false);

const lowThreshold = computed(() => auth.activeShop?.lowStockThreshold ?? 5);

async function fetchProducts(page = 1) {
  loading.value = true;
  try {
    const { data } = await api.get('/products', {
      params: {
        page,
        search: search.value || undefined,
        includeArchived: includeArchived.value ? 'true' : undefined,
      },
    });
    products.value = data.data || [];
    meta.value = data.meta || null;
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    loading.value = false;
  }
}

async function handleArchive(product) {
  const ok = await ui.confirm({
    title: t('common.archive'),
    message: t('products.archiveConfirm'),
    confirmText: t('common.archive'),
    danger: true,
  });
  if (!ok) return;
  try {
    await api.delete(`/products/${product.id}`);
    ui.notify('Product archived');
    fetchProducts(meta.value?.page || 1);
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  }
}

onMounted(() => fetchProducts(1));
</script>
