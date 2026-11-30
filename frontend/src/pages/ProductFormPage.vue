<template>
  <div class="mx-auto max-w-3xl space-y-5">
    <div class="flex items-center justify-between">
      <h1 class="text-xl font-bold text-slate-900">
        {{ isEdit ? t('products.editTitle') : t('products.addTitle') }}
      </h1>
      <RouterLink to="/products" class="btn-secondary text-xs">{{ t('common.back') }}</RouterLink>
    </div>

    <LoadingSpinner v-if="loading" />

    <form v-else class="space-y-5" @submit.prevent="handleSubmit">
      <div class="card space-y-4 p-6">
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
            <input
              v-model.number="form.stockQuantity"
              type="number"
              min="0"
              required
              class="input-field"
              :disabled="form.variants.length > 0"
            />
            <p v-if="form.variants.length > 0" class="mt-1 text-[11px] text-slate-500">
              Auto-calculated from variant stock ({{ totalVariantStock }} units)
            </p>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label class="label-text">{{ t('products.price') }} *</label>
            <input v-model="form.price" type="number" step="0.01" min="0" required class="input-field" />
          </div>
          <div>
            <label class="label-text">{{ t('products.purchasePrice') }} (for Profit Calculation)</label>
            <input v-model="form.purchasePrice" type="number" step="0.01" min="0" class="input-field" />
          </div>
        </div>

        <div>
          <label class="label-text">{{ t('products.description') }}</label>
          <textarea v-model="form.description" rows="2" class="input-field"></textarea>
        </div>

        <div v-if="isEdit" class="flex items-center gap-2">
          <input id="isActive" v-model="form.isActive" type="checkbox" class="rounded border-slate-300" />
          <label for="isActive" class="text-sm text-slate-700">Active</label>
        </div>
      </div>

      <!-- Product Variants (Size / Color) -->
      <div class="card space-y-4 p-6">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-semibold text-slate-900">Product Variants (Size / Color)</h2>
            <p class="text-xs text-slate-500">Optional: add Size and Color options with individual stock &amp; SKU</p>
          </div>
          <button type="button" class="btn-secondary px-3 py-1.5 text-xs" @click="addVariant">
            + Add Variant
          </button>
        </div>

        <div v-if="form.variants.length" class="space-y-3">
          <div
            v-for="(v, idx) in form.variants"
            :key="idx"
            class="grid grid-cols-2 gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-12 sm:items-end"
          >
            <div class="sm:col-span-2">
              <label class="label-text">Size</label>
              <input v-model="v.size" type="text" class="input-field" placeholder="M / L / XL" />
            </div>
            <div class="sm:col-span-2">
              <label class="label-text">Color</label>
              <input v-model="v.color" type="text" class="input-field" placeholder="Black / Red" />
            </div>
            <div class="sm:col-span-2">
              <label class="label-text">SKU</label>
              <input v-model="v.sku" type="text" class="input-field" placeholder="VAR-01" />
            </div>
            <div class="sm:col-span-2">
              <label class="label-text">Price (৳)</label>
              <input v-model="v.price" type="number" step="0.01" min="0" class="input-field" placeholder="Default" />
            </div>
            <div class="sm:col-span-2">
              <label class="label-text">Cost (৳)</label>
              <input v-model="v.purchasePrice" type="number" step="0.01" min="0" class="input-field" placeholder="Default" />
            </div>
            <div class="sm:col-span-1">
              <label class="label-text">Stock</label>
              <input v-model.number="v.stockQuantity" type="number" min="0" required class="input-field px-2" />
            </div>
            <div class="flex justify-end sm:col-span-1">
              <button
                type="button"
                class="rounded-lg px-2 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                @click="removeVariant(idx)"
              >
                ✕
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="flex justify-end gap-3">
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
  variants: [],
});

const totalVariantStock = computed(() =>
  form.variants.reduce((sum, v) => sum + (Number(v.stockQuantity) || 0), 0)
);

function addVariant() {
  form.variants.push({
    size: '',
    color: '',
    sku: '',
    price: '',
    purchasePrice: '',
    stockQuantity: 0,
  });
}

function removeVariant(idx) {
  form.variants.splice(idx, 1);
}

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
    form.variants = (p.variants || []).map((v) => ({
      id: v.id,
      size: v.size || '',
      color: v.color || '',
      sku: v.sku || '',
      price: v.price ?? '',
      purchasePrice: v.purchasePrice ?? '',
      stockQuantity: v.stockQuantity,
    }));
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
      stockQuantity: form.variants.length > 0 ? totalVariantStock.value : Number(form.stockQuantity),
      isActive: form.isActive,
      variants: form.variants.map((v) => ({
        ...(v.id ? { id: v.id } : {}),
        size: v.size || null,
        color: v.color || null,
        sku: v.sku || null,
        price: v.price !== '' ? v.price : null,
        purchasePrice: v.purchasePrice !== '' ? v.purchasePrice : null,
        stockQuantity: Number(v.stockQuantity) || 0,
      })),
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
