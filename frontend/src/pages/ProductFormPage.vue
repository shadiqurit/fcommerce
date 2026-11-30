<template>
  <div class="mx-auto max-w-2xl space-y-5">
    <div class="flex items-center justify-between">
      <h1 class="text-xl font-bold text-slate-900">
        {{ isEdit ? t('products.editTitle') : t('products.addTitle') }}
      </h1>
      <RouterLink to="/products" class="btn-secondary text-xs">{{ t('common.back') }}</RouterLink>
    </div>

    <LoadingSpinner v-if="loading" />

    <form v-else class="card space-y-4 p-6" @submit.prevent="handleSubmit">
      <div>
        <label class="label-text">{{ t('products.productName') }} *</label>
        <input v-model="form.productName" type="text" required class="input-field" />
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label class="label-text">{{ t('products.sku') }}</label>
          <input v-model="form.sku" type="text" class="input-field" placeholder="SKU-001" />
        </div>
        <div>
          <label class="label-text">{{ t('products.stockQuantity') }}</label>
          <input v-model.number="form.stockQuantity" type="number" min="0" required class="input-field" />
        </div>
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label class="label-text">{{ t('products.price') }} *</label>
          <input v-model="form.price" type="number" step="0.01" min="0" required class="input-field" />
        </div>
        <div>
          <label class="label-text">{{ t('products.purchasePrice') }}</label>
          <input v-model="form.purchasePrice" type="number" step="0.01" min="0" class="input-field" />
        </div>
      </div>

      <div>
        <label class="label-text">{{ t('products.description') }}</label>
        <textarea v-model="form.description" rows="3" class="input-field"></textarea>
      </div>

      <div v-if="isEdit" class="flex items-center gap-2">
        <input id="isActive" v-model="form.isActive" type="checkbox" class="rounded border-slate-300" />
        <label for="isActive" class="text-sm text-slate-700">Active</label>
      </div>

      <div class="flex justify-end gap-3 pt-2">
        <RouterLink to="/products" class="btn-secondary">{{ t('common.cancel') }}</RouterLink>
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
  productName: '',
  sku: '',
  description: '',
  price: '',
  purchasePrice: '',
  stockQuantity: 0,
  isActive: true,
});

async function loadProduct() {
  if (!isEdit.value) return;
  loading.value = true;
  try {
    const { data } = await api.get(`/products/${route.params.id}`);
    const p = data.data;
    form.productName = p.productName;
    form.sku = p.sku || '';
    form.description = p.description || '';
    form.price = p.price;
    form.purchasePrice = p.purchasePrice || '';
    form.stockQuantity = p.stockQuantity;
    form.isActive = p.isActive;
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
    router.push('/products');
  } finally {
    loading.value = false;
  }
}

async function handleSubmit() {
  saving.value = true;
  try {
    const payload = {
      productName: form.productName,
      sku: form.sku || null,
      description: form.description || null,
      price: form.price,
      purchasePrice: form.purchasePrice !== '' ? form.purchasePrice : null,
      stockQuantity: Number(form.stockQuantity),
      isActive: form.isActive,
    };

    if (isEdit.value) {
      await api.put(`/products/${route.params.id}`, payload);
      ui.notify('Product updated');
    } else {
      await api.post('/products', payload);
      ui.notify('Product created');
    }
    router.push('/products');
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    saving.value = false;
  }
}

onMounted(loadProduct);
</script>
