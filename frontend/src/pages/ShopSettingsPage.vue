<template>
  <div class="mx-auto max-w-4xl space-y-6">
    <div>
      <h1 class="text-xl font-bold text-slate-900">{{ t('settings.title') }}</h1>
      <p class="text-sm text-slate-500">{{ t('settings.subtitle') }}</p>
    </div>

    <!-- Current SaaS Plan & Limits -->
    <div v-if="auth.accountPlan" class="card p-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p class="text-xs font-medium uppercase tracking-wider text-slate-500">SaaS Plan</p>
          <div class="mt-1 flex items-center gap-2">
            <span class="rounded-full bg-emerald-100 px-3 py-0.5 text-sm font-bold text-emerald-800">
              {{ auth.accountPlan.code }}
            </span>
            <span class="text-xs text-slate-600">
              Shops:
              <strong>{{ auth.accountPlan.ownedShopsCount }} / {{ auth.accountPlan.maxShops ?? 'Unlimited' }}</strong>
            </span>
          </div>
        </div>
        <div class="flex flex-wrap gap-3 text-xs text-slate-600">
          <span class="rounded-lg bg-slate-100 px-2.5 py-1">
            Products: <strong>{{ auth.activeShop?.planLimits?.maxProducts ?? 'Unlimited' }}</strong>
          </span>
          <span class="rounded-lg bg-slate-100 px-2.5 py-1">
            Orders/mo: <strong>{{ auth.activeShop?.planLimits?.maxMonthlyOrders ?? 'Unlimited' }}</strong>
          </span>
          <span class="rounded-lg bg-slate-100 px-2.5 py-1">
            Reports: <strong>{{ auth.activeShop?.planLimits?.features?.reports ? 'Included' : 'Upgrade Required' }}</strong>
          </span>
        </div>
      </div>
    </div>

    <!-- Active Shop Settings -->
    <form v-if="auth.activeShop" class="card space-y-4 p-6" @submit.prevent="handleUpdateShop">
      <h2 class="text-base font-semibold text-slate-900">{{ auth.activeShop.shopName }}</h2>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label class="label-text">{{ t('settings.shopName') }} *</label>
          <input v-model="editForm.shopName" type="text" required class="input-field" />
        </div>
        <div>
          <label class="label-text">{{ t('settings.facebookPageName') }}</label>
          <input v-model="editForm.facebookPageName" type="text" class="input-field" />
        </div>
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label class="label-text">{{ t('settings.phone') }}</label>
          <input v-model="editForm.phone" type="text" class="input-field" />
        </div>
        <div>
          <label class="label-text">{{ t('settings.logoUrl') }}</label>
          <input v-model="editForm.logoUrl" type="url" class="input-field" placeholder="https://..." />
        </div>
      </div>

      <div>
        <label class="label-text">{{ t('settings.address') }}</label>
        <textarea v-model="editForm.address" rows="2" class="input-field"></textarea>
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label class="label-text">{{ t('settings.lowStockThreshold') }}</label>
          <input v-model.number="editForm.lowStockThreshold" type="number" min="0" class="input-field" />
        </div>
        <div>
          <label class="label-text">{{ t('settings.stockDeductionRule') }}</label>
          <select v-model="editForm.stockDeductionRule" class="input-field">
            <option value="ON_CONFIRM">{{ t('settings.onConfirm') }}</option>
            <option value="ON_CREATE">{{ t('settings.onCreate') }}</option>
          </select>
        </div>
      </div>

      <div class="flex justify-end pt-2">
        <button type="submit" class="btn-primary" :disabled="saving">
          {{ saving ? t('common.saving') : t('common.save') }}
        </button>
      </div>
    </form>

    <!-- Create Additional Shop -->
    <form class="card space-y-4 p-6" @submit.prevent="handleCreateShop">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-semibold text-slate-900">{{ t('settings.newShopTitle') }}</h2>
        <span v-if="auth.accountPlan && !auth.accountPlan.canCreateShop" class="rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800">
          Limit reached ({{ auth.accountPlan.ownedShopsCount }}/{{ auth.accountPlan.maxShops }}) — Upgrade to PRO (10 shops) or ENTERPRISE (Unlimited)
        </span>
      </div>
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label class="label-text">{{ t('settings.shopName') }} *</label>
          <input v-model="newShop.shopName" type="text" required class="input-field" :disabled="auth.accountPlan && !auth.accountPlan.canCreateShop" />
        </div>
        <div>
          <label class="label-text">{{ t('settings.facebookPageName') }}</label>
          <input v-model="newShop.facebookPageName" type="text" class="input-field" :disabled="auth.accountPlan && !auth.accountPlan.canCreateShop" />
        </div>
        <div>
          <label class="label-text">{{ t('settings.phone') }}</label>
          <input v-model="newShop.phone" type="text" class="input-field" :disabled="auth.accountPlan && !auth.accountPlan.canCreateShop" />
        </div>
      </div>
      <div class="flex justify-end">
        <button
          type="submit"
          class="btn-secondary"
          :disabled="creating || (auth.accountPlan && !auth.accountPlan.canCreateShop)"
        >
          {{ creating ? t('common.saving') : t('common.createShop') }}
        </button>
      </div>
    </form>
  </div>
</template>

<script setup>
import { ref, reactive, watchEffect } from 'vue';
import { api, getApiErrorMessage } from '@/services/api.js';
import { useAuthStore } from '@/stores/auth.js';
import { useUiStore } from '@/stores/ui.js';
import { useI18n } from '@/i18n/index.js';

const auth = useAuthStore();
const ui = useUiStore();
const { t } = useI18n();

const saving = ref(false);
const creating = ref(false);

const editForm = reactive({
  shopName: '',
  facebookPageName: '',
  phone: '',
  address: '',
  logoUrl: '',
  lowStockThreshold: 5,
  stockDeductionRule: 'ON_CONFIRM',
});

const newShop = reactive({
  shopName: '',
  facebookPageName: '',
  phone: '',
});

watchEffect(() => {
  if (auth.activeShop) {
    editForm.shopName = auth.activeShop.shopName || '';
    editForm.facebookPageName = auth.activeShop.facebookPageName || '';
    editForm.phone = auth.activeShop.phone || '';
    editForm.address = auth.activeShop.address || '';
    editForm.logoUrl = auth.activeShop.logoUrl || '';
    editForm.lowStockThreshold = auth.activeShop.lowStockThreshold ?? 5;
    editForm.stockDeductionRule = auth.activeShop.stockDeductionRule || 'ON_CONFIRM';
  }
});

async function handleUpdateShop() {
  if (!auth.activeShop) return;
  saving.value = true;
  try {
    await api.put(`/shops/${auth.activeShop.id}`, editForm);
    await auth.refreshShops();
    ui.notify('Shop settings updated');
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    saving.value = false;
  }
}

async function handleCreateShop() {
  creating.value = true;
  try {
    const { data } = await api.post('/shops', newShop);
    await auth.fetchMe();
    await auth.switchShop(data.data.id);
    Object.assign(newShop, { shopName: '', facebookPageName: '', phone: '' });
    ui.notify('New shop created and activated');
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    creating.value = false;
  }
}
</script>
