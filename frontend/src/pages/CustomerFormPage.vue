<template>
  <div class="mx-auto max-w-2xl space-y-5">
    <div class="flex items-center justify-between">
      <h1 class="text-xl font-bold text-slate-900">
        {{ isEdit ? t('customers.editTitle') : t('customers.addTitle') }}
      </h1>
      <RouterLink to="/customers" class="btn-secondary text-xs">{{ t('common.back') }}</RouterLink>
    </div>

    <LoadingSpinner v-if="loading" />

    <form v-else class="card space-y-4 p-6" @submit.prevent="handleSubmit">
      <div>
        <label class="label-text">{{ t('customers.name') }} *</label>
        <input v-model="form.name" type="text" required class="input-field" />
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label class="label-text">{{ t('customers.phone') }} *</label>
          <input v-model="form.phone" type="text" required class="input-field" placeholder="017XXXXXXXX" />
        </div>
        <div>
          <label class="label-text">{{ t('customers.alternativePhone') }}</label>
          <input v-model="form.alternativePhone" type="text" class="input-field" />
        </div>
      </div>

      <div>
        <label class="label-text">{{ t('customers.address') }}</label>
        <textarea v-model="form.address" rows="3" class="input-field"></textarea>
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label class="label-text">{{ t('customers.district') }}</label>
          <input v-model="form.district" type="text" class="input-field" placeholder="Dhaka" />
        </div>
        <div>
          <label class="label-text">{{ t('customers.area') }}</label>
          <input v-model="form.area" type="text" class="input-field" placeholder="Mirpur / Dhanmondi" />
        </div>
      </div>

      <div class="flex justify-end gap-3 pt-2">
        <RouterLink to="/customers" class="btn-secondary">{{ t('common.cancel') }}</RouterLink>
        <button type="submit" class="btn-primary" :disabled="saving">
          {{ saving ? t('common.saving') : t('common.save') }}
        </button>
      </div>
    </form>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api, getApiErrorMessage } from '@/services/api.js';
import { useUiStore } from '@/stores/ui.js';
import { useI18n } from '@/i18n/index.js';
import LoadingSpinner from '@/components/LoadingSpinner.vue';

const route = useRoute();
const router = useRouter();
const ui = useUiStore();
const { t } = useI18n();

const isEdit = computed(() => Boolean(route.params.id));
const loading = ref(false);
const saving = ref(false);

const form = reactive({
  name: '',
  phone: '',
  alternativePhone: '',
  address: '',
  district: '',
  area: '',
});

async function loadCustomer() {
  if (!isEdit.value) return;
  loading.value = true;
  try {
    const { data } = await api.get(`/customers/${route.params.id}`);
    const c = data.data;
    form.name = c.name;
    form.phone = c.phone;
    form.alternativePhone = c.alternativePhone || '';
    form.address = c.address || '';
    form.district = c.district || '';
    form.area = c.area || '';
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
    router.push('/customers');
  } finally {
    loading.value = false;
  }
}

async function handleSubmit() {
  saving.value = true;
  try {
    if (isEdit.value) {
      await api.put(`/customers/${route.params.id}`, form);
      ui.notify('Customer updated');
    } else {
      await api.post('/customers', form);
      ui.notify('Customer created');
    }
    router.push('/customers');
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    saving.value = false;
  }
}

onMounted(loadCustomer);
</script>
