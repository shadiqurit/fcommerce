<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="text-xl font-bold text-slate-900">{{ t('customers.title') }}</h1>
      <RouterLink to="/customers/new" class="btn-primary">{{ t('customers.addTitle') }}</RouterLink>
    </div>

    <div class="card p-4">
      <div class="flex flex-wrap items-center gap-3">
        <input
          v-model="search"
          type="text"
          class="input-field max-w-md"
          :placeholder="t('customers.searchPlaceholder')"
          @keyup.enter="fetchCustomers(1)"
        />
        <button type="button" class="btn-secondary text-xs" @click="fetchCustomers(1)">
          {{ t('common.search') }}
        </button>
      </div>
    </div>

    <div class="card overflow-hidden">
      <LoadingSpinner v-if="loading" />
      <template v-else-if="customers.length">
        <!-- Mobile Cards -->
        <div class="divide-y divide-slate-200 md:hidden">
          <div v-for="c in customers" :key="c.id" class="space-y-2 p-4">
            <div class="flex items-start justify-between gap-2">
              <div>
                <RouterLink :to="`/customers/${c.id}`" class="font-semibold text-emerald-700 hover:underline">
                  {{ c.name }}
                </RouterLink>
                <p class="font-mono text-xs text-slate-600">{{ c.phone }}</p>
                <p v-if="c.area || c.district" class="text-xs text-slate-500">
                  {{ [c.area, c.district].filter(Boolean).join(', ') }}
                </p>
              </div>
              <div class="text-right text-xs">
                <p class="font-semibold text-slate-900">{{ formatBDT(c.totalPurchaseAmount) }}</p>
                <p :class="Number(c.totalDue) > 0 ? 'text-rose-700 font-medium' : 'text-slate-500'">
                  {{ t('customers.totalDue') }}: {{ formatBDT(c.totalDue) }}
                </p>
              </div>
            </div>
            <div class="flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
              <span class="text-slate-500">{{ t('customers.totalOrders') }}: {{ c.totalOrders }}</span>
              <div class="inline-flex gap-3 font-medium">
                <RouterLink :to="`/customers/${c.id}`" class="text-slate-700 hover:underline">{{ t('common.view') }}</RouterLink>
                <RouterLink :to="`/customers/${c.id}/edit`" class="text-emerald-700 hover:underline">{{ t('common.edit') }}</RouterLink>
              </div>
            </div>
          </div>
        </div>

        <!-- Desktop Table -->
        <div class="hidden overflow-x-auto md:block">
          <table class="w-full text-left text-sm">
            <thead class="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
              <tr>
                <th class="px-4 py-3">{{ t('customers.name') }}</th>
                <th class="px-4 py-3">{{ t('customers.phone') }}</th>
                <th class="px-4 py-3">{{ t('customers.district') }}</th>
                <th class="px-4 py-3 text-right">{{ t('customers.totalOrders') }}</th>
                <th class="px-4 py-3 text-right">{{ t('customers.totalPurchase') }}</th>
                <th class="px-4 py-3 text-right">{{ t('customers.totalDue') }}</th>
                <th class="px-4 py-3 text-right">{{ t('common.actions') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="c in customers" :key="c.id" class="hover:bg-slate-50">
                <td class="px-4 py-3 font-medium text-slate-900">
                  <RouterLink :to="`/customers/${c.id}`" class="text-emerald-700 hover:underline">
                    {{ c.name }}
                  </RouterLink>
                </td>
                <td class="px-4 py-3 font-mono text-xs text-slate-700">{{ c.phone }}</td>
                <td class="px-4 py-3 text-slate-600">{{ [c.area, c.district].filter(Boolean).join(', ') || '—' }}</td>
                <td class="px-4 py-3 text-right">{{ c.totalOrders }}</td>
                <td class="px-4 py-3 text-right font-medium">{{ formatBDT(c.totalPurchaseAmount) }}</td>
                <td class="px-4 py-3 text-right font-medium" :class="Number(c.totalDue) > 0 ? 'text-rose-700' : 'text-slate-600'">
                  {{ formatBDT(c.totalDue) }}
                </td>
                <td class="px-4 py-3 text-right">
                  <div class="inline-flex gap-3">
                    <RouterLink :to="`/customers/${c.id}`" class="text-xs font-medium text-slate-700 hover:underline">
                      {{ t('common.view') }}
                    </RouterLink>
                    <RouterLink :to="`/customers/${c.id}/edit`" class="text-xs font-medium text-emerald-700 hover:underline">
                      {{ t('common.edit') }}
                    </RouterLink>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <PaginationBar :meta="meta" @change="fetchCustomers" />
      </template>
      <EmptyState v-else />
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { api, getApiErrorMessage } from '@/services/api.js';
import { useUiStore } from '@/stores/ui.js';
import { useI18n } from '@/i18n/index.js';
import { formatBDT } from '@/composables/useFormat.js';
import LoadingSpinner from '@/components/LoadingSpinner.vue';
import EmptyState from '@/components/EmptyState.vue';
import PaginationBar from '@/components/PaginationBar.vue';

const ui = useUiStore();
const { t } = useI18n();

const customers = ref([]);
const meta = ref(null);
const loading = ref(true);
const search = ref('');

async function fetchCustomers(page = 1) {
  loading.value = true;
  try {
    const { data } = await api.get('/customers', {
      params: { page, search: search.value || undefined },
    });
    customers.value = data.data || [];
    meta.value = data.meta || null;
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    loading.value = false;
  }
}

onMounted(() => fetchCustomers(1));
</script>
