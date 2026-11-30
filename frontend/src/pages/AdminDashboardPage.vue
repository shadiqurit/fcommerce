<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-xl font-bold text-slate-900">{{ t('admin.title') }}</h1>
      <p class="text-sm text-slate-500">{{ t('admin.subtitle') }}</p>
    </div>

    <LoadingSpinner v-if="loadingOverview" />

    <!-- KPI Cards -->
    <div v-else-if="overview" class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
      <div class="card p-4">
        <p class="text-xs text-slate-500">{{ t('admin.totalUsers') }}</p>
        <p class="mt-1 text-2xl font-bold text-slate-900">{{ overview.totalUsers }}</p>
      </div>
      <div class="card p-4">
        <p class="text-xs text-slate-500">{{ t('admin.totalShops') }}</p>
        <p class="mt-1 text-2xl font-bold text-slate-900">{{ overview.totalShops }}</p>
      </div>
      <div class="card p-4">
        <p class="text-xs text-emerald-700">{{ t('admin.activeSubs') }}</p>
        <p class="mt-1 text-2xl font-bold text-emerald-700">{{ overview.subscriptions.active }}</p>
      </div>
      <div class="card p-4">
        <p class="text-xs text-sky-700">{{ t('admin.trialSubs') }}</p>
        <p class="mt-1 text-2xl font-bold text-sky-700">{{ overview.subscriptions.trial }}</p>
      </div>
      <div class="card p-4">
        <p class="text-xs text-rose-700">{{ t('admin.expiredSubs') }}</p>
        <p class="mt-1 text-2xl font-bold text-rose-700">
          {{ overview.subscriptions.expired + overview.subscriptions.cancelled }}
        </p>
      </div>
      <div class="card p-4">
        <p class="text-xs text-slate-500">{{ t('admin.totalOrders') }}</p>
        <p class="mt-1 text-2xl font-bold text-slate-900">{{ overview.totalOrders }}</p>
      </div>
    </div>

    <!-- Tabs -->
    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2">
      <div class="flex gap-2">
        <button
          type="button"
          class="rounded-lg px-4 py-2 text-xs font-semibold transition-colors"
          :class="activeTab === 'shops' ? 'bg-emerald-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'"
          @click="switchTab('shops')"
        >
          {{ t('admin.shopsTab') }}
        </button>
        <button
          type="button"
          class="rounded-lg px-4 py-2 text-xs font-semibold transition-colors"
          :class="activeTab === 'users' ? 'bg-emerald-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'"
          @click="switchTab('users')"
        >
          {{ t('admin.usersTab') }}
        </button>
      </div>

      <div class="flex gap-2">
        <input
          v-model="search"
          type="text"
          class="input-field w-56 py-1.5 text-xs"
          :placeholder="t('common.search')"
          @keyup.enter="loadTab(1)"
        />
        <button type="button" class="btn-secondary px-3 py-1.5 text-xs" @click="loadTab(1)">
          {{ t('common.search') }}
        </button>
      </div>
    </div>

    <!-- Shops & Subscriptions Tab -->
    <div v-if="activeTab === 'shops'" class="card overflow-hidden">
      <LoadingSpinner v-if="loadingTab" />
      <template v-else-if="shops.length">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead class="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
              <tr>
                <th class="px-4 py-3">{{ t('settings.shopName') }}</th>
                <th class="px-4 py-3">{{ t('admin.owner') }}</th>
                <th class="px-4 py-3 text-right">{{ t('nav.orders') }}</th>
                <th class="px-4 py-3">{{ t('admin.plan') }}</th>
                <th class="px-4 py-3">{{ t('common.status') }}</th>
                <th class="px-4 py-3">{{ t('admin.expiresAt') }}</th>
                <th class="px-4 py-3 text-right">{{ t('common.actions') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="s in shops" :key="s.id" class="hover:bg-slate-50">
                <td class="px-4 py-3">
                  <p class="font-semibold text-slate-900">{{ s.shopName }}</p>
                  <p v-if="s.facebookPageName" class="text-xs text-slate-500">{{ s.facebookPageName }}</p>
                </td>
                <td class="px-4 py-3">
                  <p class="font-medium text-slate-900">{{ s.owner?.name }}</p>
                  <p class="text-xs text-slate-500">{{ s.owner?.email }}</p>
                </td>
                <td class="px-4 py-3 text-right text-xs text-slate-700">
                  {{ s._count?.orders || 0 }}
                </td>
                <td class="px-4 py-3 font-mono text-xs font-semibold text-slate-700">
                  {{ s.subscription?.planName || '—' }}
                </td>
                <td class="px-4 py-3">
                  <span
                    class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold"
                    :class="subBadgeClass(s.effectiveSubscriptionStatus)"
                  >
                    {{ s.effectiveSubscriptionStatus }}
                  </span>
                </td>
                <td class="px-4 py-3 text-xs text-slate-600">
                  {{ s.subscription?.expiresAt ? formatDate(s.subscription.expiresAt) : t('admin.lifetime') }}
                </td>
                <td class="px-4 py-3 text-right">
                  <button
                    type="button"
                    class="btn-primary px-3 py-1.5 text-xs"
                    @click="openSubModal(s)"
                  >
                    {{ t('admin.manageSub') }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <PaginationBar :meta="meta" @change="loadTab" />
      </template>
      <EmptyState v-else />
    </div>

    <!-- Users Tab -->
    <div v-else class="card overflow-hidden">
      <LoadingSpinner v-if="loadingTab" />
      <template v-else-if="users.length">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead class="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
              <tr>
                <th class="px-4 py-3">{{ t('auth.name') }}</th>
                <th class="px-4 py-3">{{ t('auth.email') }}</th>
                <th class="px-4 py-3">{{ t('auth.phone') }}</th>
                <th class="px-4 py-3 text-right">{{ t('admin.totalShops') }}</th>
                <th class="px-4 py-3">{{ t('common.status') }}</th>
                <th class="px-4 py-3">{{ t('common.date') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="u in users" :key="u.id" class="hover:bg-slate-50">
                <td class="px-4 py-3 font-medium text-slate-900">{{ u.name }}</td>
                <td class="px-4 py-3 text-xs text-slate-700">{{ u.email }}</td>
                <td class="px-4 py-3 font-mono text-xs text-slate-600">{{ u.phone || '—' }}</td>
                <td class="px-4 py-3 text-right font-medium">{{ u._count?.ownedShops || 0 }}</td>
                <td class="px-4 py-3">
                  <span
                    class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold"
                    :class="u.isSuperAdmin ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'"
                  >
                    {{ u.isSuperAdmin ? t('admin.superAdminRole') : t('admin.regularUser') }}
                  </span>
                </td>
                <td class="px-4 py-3 text-xs text-slate-500">{{ formatDate(u.createdAt) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <PaginationBar :meta="meta" @change="loadTab" />
      </template>
      <EmptyState v-else />
    </div>

    <!-- Subscription Activation Modal -->
    <div
      v-if="subModal.open"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <div class="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <h3 class="text-base font-bold text-slate-900">{{ t('admin.modalTitle') }}</h3>
        <p class="mt-0.5 text-xs text-slate-500">{{ subModal.shopName }}</p>

        <form class="mt-4 space-y-4" @submit.prevent="saveSubscription">
          <div>
            <label class="label-text">{{ t('admin.plan') }}</label>
            <select v-model="subModal.planName" class="input-field">
              <option value="FREE">FREE (1 Shop · 25 Products · 50 Orders/mo)</option>
              <option value="STARTER">STARTER (1 Shop · 500 Products · 1000 Orders/mo · Reports)</option>
              <option value="PRO">PRO (10 Shops · Unlimited Products &amp; Orders · Reports)</option>
              <option value="ENTERPRISE">ENTERPRISE (Unlimited Shops · All Features)</option>
            </select>
          </div>

          <div>
            <label class="label-text">{{ t('common.status') }}</label>
            <select v-model="subModal.status" class="input-field">
              <option value="ACTIVE">ACTIVE</option>
              <option value="TRIAL">TRIAL</option>
              <option value="EXPIRED">EXPIRED</option>
              <option value="CANCELLED">CANCELLED</option>
            </select>
          </div>

          <div>
            <label class="label-text">{{ t('admin.duration') }}</label>
            <div class="grid grid-cols-4 gap-2">
              <button
                v-for="d in [30, 90, 365, null]"
                :key="String(d)"
                type="button"
                class="rounded-lg border px-2 py-1.5 text-xs font-medium"
                :class="
                  subModal.durationDays === d
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                "
                @click="selectDuration(d)"
              >
                {{ d ? `${d}d` : t('admin.lifetime') }}
              </button>
            </div>
          </div>

          <div>
            <label class="label-text">{{ t('admin.customExpiry') }}</label>
            <input
              v-model="subModal.expiresAt"
              type="date"
              class="input-field"
              @input="subModal.durationDays = undefined"
            />
          </div>

          <div class="flex justify-end gap-2 pt-2">
            <button type="button" class="btn-secondary" @click="subModal.open = false">
              {{ t('common.cancel') }}
            </button>
            <button type="submit" class="btn-primary" :disabled="savingSub">
              {{ savingSub ? t('common.saving') : t('common.save') }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue';
import { api, getApiErrorMessage } from '@/services/api.js';
import { useUiStore } from '@/stores/ui.js';
import { useI18n } from '@/i18n/index.js';
import { formatDate, toInputDate } from '@/composables/useFormat.js';
import LoadingSpinner from '@/components/LoadingSpinner.vue';
import EmptyState from '@/components/EmptyState.vue';
import PaginationBar from '@/components/PaginationBar.vue';

const ui = useUiStore();
const { t } = useI18n();

const loadingOverview = ref(true);
const loadingTab = ref(true);
const savingSub = ref(false);
const overview = ref(null);
const activeTab = ref('shops');
const search = ref('');
const shops = ref([]);
const users = ref([]);
const meta = ref(null);

const subModal = reactive({
  open: false,
  shopId: null,
  shopName: '',
  planName: 'PRO',
  status: 'ACTIVE',
  durationDays: 30,
  expiresAt: '',
});

function subBadgeClass(status) {
  switch (status) {
    case 'ACTIVE':
      return 'bg-emerald-100 text-emerald-800';
    case 'TRIAL':
      return 'bg-sky-100 text-sky-800';
    case 'EXPIRED':
    case 'CANCELLED':
      return 'bg-rose-100 text-rose-800';
    default:
      return 'bg-slate-100 text-slate-700';
  }
}

async function fetchOverview() {
  loadingOverview.value = true;
  try {
    const { data } = await api.get('/admin/overview');
    overview.value = data.data;
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    loadingOverview.value = false;
  }
}

async function loadTab(page = 1) {
  loadingTab.value = true;
  try {
    const endpoint = activeTab.value === 'shops' ? '/admin/shops' : '/admin/users';
    const { data } = await api.get(endpoint, {
      params: { page, search: search.value || undefined },
    });
    if (activeTab.value === 'shops') {
      shops.value = data.data || [];
    } else {
      users.value = data.data || [];
    }
    meta.value = data.meta || null;
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    loadingTab.value = false;
  }
}

function switchTab(tab) {
  activeTab.value = tab;
  search.value = '';
  loadTab(1);
}

function openSubModal(shop) {
  subModal.open = true;
  subModal.shopId = shop.id;
  subModal.shopName = shop.shopName;
  const currentPlan = shop.subscription?.planName || 'PRO';
  subModal.planName = currentPlan === 'FREE_MVP' ? 'FREE' : currentPlan;
  subModal.status = shop.subscription?.status || 'ACTIVE';
  subModal.durationDays = 30;
  subModal.expiresAt = shop.subscription?.expiresAt ? toInputDate(shop.subscription.expiresAt) : '';
}

function selectDuration(days) {
  subModal.durationDays = days;
  subModal.expiresAt = '';
}

async function saveSubscription() {
  savingSub.value = true;
  try {
    const payload = {
      planName: subModal.planName,
      status: subModal.status,
      durationDays: subModal.durationDays || null,
      expiresAt: subModal.expiresAt || null,
    };
    await api.put(`/admin/shops/${subModal.shopId}/subscription`, payload);
    ui.notify('Subscription updated successfully');
    subModal.open = false;
    await Promise.all([fetchOverview(), loadTab(meta.value?.page || 1)]);
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    savingSub.value = false;
  }
}

onMounted(async () => {
  await Promise.all([fetchOverview(), loadTab(1)]);
});
</script>
