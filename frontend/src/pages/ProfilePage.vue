<template>
  <div class="mx-auto max-w-2xl space-y-5">
    <div>
      <h1 class="text-xl font-bold text-slate-900">{{ t('profile.title') }}</h1>
      <p class="text-sm text-slate-500">{{ t('profile.subtitle') }}</p>
    </div>

    <form class="card space-y-4 p-6" @submit.prevent="handleSubmit">
      <div>
        <label class="label-text">{{ t('auth.name') }} *</label>
        <input v-model="form.name" type="text" required class="input-field" />
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label class="label-text">{{ t('auth.email') }}</label>
          <input :value="auth.user?.email" type="email" disabled class="input-field" />
        </div>
        <div>
          <label class="label-text">{{ t('auth.phone') }}</label>
          <input v-model="form.phone" type="text" class="input-field" />
        </div>
      </div>

      <div class="border-t border-slate-200 pt-4">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label class="label-text">{{ t('profile.currentPassword') }}</label>
            <input v-model="form.currentPassword" type="password" class="input-field" />
          </div>
          <div>
            <label class="label-text">{{ t('profile.newPassword') }}</label>
            <input v-model="form.newPassword" type="password" minlength="6" class="input-field" />
          </div>
        </div>
      </div>

      <div class="flex justify-end pt-2">
        <button type="submit" class="btn-primary" :disabled="saving">
          {{ saving ? t('common.saving') : t('common.save') }}
        </button>
      </div>
    </form>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue';
import { api, getApiErrorMessage } from '@/services/api.js';
import { useAuthStore } from '@/stores/auth.js';
import { useUiStore } from '@/stores/ui.js';
import { useI18n } from '@/i18n/index.js';

const auth = useAuthStore();
const ui = useUiStore();
const { t } = useI18n();

const saving = ref(false);
const form = reactive({
  name: '',
  phone: '',
  currentPassword: '',
  newPassword: '',
});

onMounted(() => {
  form.name = auth.user?.name || '';
  form.phone = auth.user?.phone || '';
});

async function handleSubmit() {
  saving.value = true;
  try {
    const payload = {
      name: form.name,
      phone: form.phone || null,
    };
    if (form.newPassword) {
      payload.currentPassword = form.currentPassword;
      payload.newPassword = form.newPassword;
    }
    const { data } = await api.put('/auth/me', payload);
    auth.applySession(data.data);
    form.currentPassword = '';
    form.newPassword = '';
    ui.notify('Profile updated');
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    saving.value = false;
  }
}
</script>
