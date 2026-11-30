<template>
  <div class="mx-auto max-w-4xl space-y-6">
    <div>
      <h1 class="text-xl font-bold text-slate-900">{{ t('settings.title') }}</h1>
      <p class="text-sm text-slate-500">{{ t('settings.subtitle') }}</p>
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
      <h2 class="text-base font-semibold text-slate-900">{{ t('settings.newShopTitle') }}</h2>
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label class="label-text">{{ t('settings.shopName') }} *</label>
          <input v-model="newShop.shopName" type="text" required class="input-field" />
        </div>
        <div>
          <label class="label-text">{{ t('settings.facebookPageName') }}</label>
          <input v-model="newShop.facebookPageName" type="text" class="input-field" />
        </div>
        <div>
          <label class="label-text">{{ t('settings.phone') }}</label>
          <input v-model="newShop.phone" type="text" class="input-field" />
        </div>
      </div>
      <div class="flex justify-end">
        <button type="submit" class="btn-secondary" :disabled="creating">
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
    await auth.refreshShops();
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
