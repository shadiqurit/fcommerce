<template>
  <div class="flex min-h-screen items-center justify-center bg-slate-50 p-4">
    <div class="w-full max-w-md">
      <div class="mb-6 flex items-center justify-between">
        <div class="flex items-center gap-2.5">
          <div class="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-base font-bold text-white">
            P
          </div>
          <span class="text-lg font-bold text-slate-900">{{ t('appName') }}</span>
        </div>
        <div class="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-medium">
          <button
            type="button"
            class="rounded-md px-2.5 py-1"
            :class="locale === 'en' ? 'bg-emerald-600 text-white' : 'text-slate-600'"
            @click="setLocale('en')"
          >
            EN
          </button>
          <button
            type="button"
            class="rounded-md px-2.5 py-1"
            :class="locale === 'bn' ? 'bg-emerald-600 text-white' : 'text-slate-600'"
            @click="setLocale('bn')"
          >
            বাংলা
          </button>
        </div>
      </div>

      <div class="card p-6 sm:p-8">
        <h1 class="text-xl font-bold text-slate-900">{{ t('auth.registerTitle') }}</h1>
        <p class="mt-1 text-sm text-slate-500">{{ t('auth.registerSubtitle') }}</p>

        <form class="mt-6 space-y-4" @submit.prevent="handleSubmit">
          <div>
            <label class="label-text">{{ t('auth.name') }} *</label>
            <input v-model="form.name" type="text" required class="input-field" />
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label class="label-text">{{ t('auth.email') }} *</label>
              <input v-model="form.email" type="email" required class="input-field" />
            </div>
            <div>
              <label class="label-text">{{ t('auth.phone') }}</label>
              <input v-model="form.phone" type="text" class="input-field" placeholder="017XXXXXXXX" />
            </div>
          </div>

          <div>
            <label class="label-text">{{ t('auth.password') }} *</label>
            <input v-model="form.password" type="password" required minlength="6" class="input-field" />
          </div>

          <div class="border-t border-slate-200 pt-4">
            <label class="label-text">{{ t('auth.shopName') }} *</label>
            <input v-model="form.shopName" type="text" required class="input-field" placeholder="Dhaka Style House" />
          </div>

          <div>
            <label class="label-text">{{ t('auth.facebookPageName') }}</label>
            <input v-model="form.facebookPageName" type="text" class="input-field" placeholder="@dhakastylehouse" />
          </div>

          <p v-if="error" class="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {{ error }}
          </p>

          <button type="submit" class="btn-primary w-full" :disabled="loading">
            {{ loading ? t('common.loading') : t('auth.signUp') }}
          </button>
        </form>

        <p class="mt-6 text-center text-sm text-slate-600">
          {{ t('auth.haveAccount') }}
          <RouterLink to="/login" class="font-semibold text-emerald-700 hover:underline">
            {{ t('auth.loginLink') }}
          </RouterLink>
        </p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/auth.js';
import { useI18n } from '@/i18n/index.js';
import { getApiErrorMessage } from '@/services/api.js';

const router = useRouter();
const auth = useAuthStore();
const { t, locale, setLocale } = useI18n();

const form = reactive({
  name: '',
  email: '',
  phone: '',
  password: '',
  shopName: '',
  facebookPageName: '',
});
const loading = ref(false);
const error = ref('');

async function handleSubmit() {
  loading.value = true;
  error.value = '';
  try {
    await auth.register(form);
    router.push('/');
  } catch (err) {
    error.value = getApiErrorMessage(err, 'Registration failed');
  } finally {
    loading.value = false;
  }
}
</script>
