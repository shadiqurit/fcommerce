<template>
  <div class="mx-auto max-w-5xl space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="text-xl font-bold text-slate-900">
        {{ isEdit ? t('orders.editTitle') : t('orders.createTitle') }}
      </h1>
      <RouterLink to="/orders" class="btn-secondary text-xs">{{ t('common.back') }}</RouterLink>
    </div>

    <LoadingSpinner v-if="loading" />

    <form v-else class="space-y-5" @submit.prevent="handleSubmit">
      <!-- Customer & Order Meta -->
      <div class="card p-5">
        <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div class="md:col-span-2">
            <div class="mb-1 flex items-center justify-between">
              <label class="text-xs font-medium text-slate-700">{{ t('orders.customer') }} *</label>
              <button
                type="button"
                class="text-xs font-semibold text-emerald-700 hover:underline"
                @click="quickCustomerOpen = true"
              >
                {{ t('orders.quickAddCustomer') }}
              </button>
            </div>
            <select v-model="form.customerId" required class="input-field">
              <option value="">{{ t('orders.selectCustomer') }}</option>
              <option v-for="c in customers" :key="c.id" :value="String(c.id)">
                {{ c.name }} — {{ c.phone }} {{ c.district ? `(${c.district})` : '' }}
              </option>
            </select>
          </div>

          <div>
            <label class="label-text">{{ t('orders.orderDate') }}</label>
            <input v-model="form.orderDate" type="date" class="input-field" />
          </div>
        </div>
      </div>

      <!-- Order Items -->
      <div class="card p-5">
        <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-slate-900">{{ t('orders.items') }}</h2>
          <div class="flex gap-2">
            <button type="button" class="btn-secondary px-3 py-1.5 text-xs" @click="addCatalogRow">
              + {{ t('orders.addCatalogItem') }}
            </button>
            <button type="button" class="btn-secondary px-3 py-1.5 text-xs" @click="addCustomRow">
              + {{ t('orders.addCustomItem') }}
            </button>
          </div>
        </div>

        <div class="space-y-3">
          <div
            v-for="(item, idx) in form.items"
            :key="idx"
            class="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 md:grid-cols-12 md:items-end"
          >
            <div class="md:col-span-5">
              <label class="label-text">
                {{ item.isCustom ? t('orders.customItemName') : t('orders.product') }} *
              </label>
              <select
                v-if="!item.isCustom"
                v-model="item.productId"
                required
                class="input-field"
                @change="onProductSelect(item)"
              >
                <option value="">Select product...</option>
                <option v-for="p in products" :key="p.id" :value="String(p.id)">
                  {{ p.productName }} (৳{{ p.price }} | Stock: {{ p.stockQuantity }})
                </option>
              </select>
              <select
                v-if="!item.isCustom && getProductVariants(item.productId).length"
                v-model="item.variantId"
                required
                class="input-field mt-2"
                @change="onVariantSelect(item)"
              >
                <option value="">Select Size / Color variant...</option>
                <option v-for="v in getProductVariants(item.productId)" :key="v.id" :value="String(v.id)">
                  {{ [v.size, v.color].filter(Boolean).join(' / ') || v.sku }} (Stock: {{ v.stockQuantity }})
                </option>
              </select>
              <input
                v-else-if="item.isCustom"
                v-model="item.productName"
                type="text"
                required
                class="input-field"
                placeholder="Custom item name"
              />
            </div>

            <div class="md:col-span-2">
              <label class="label-text">{{ t('orders.qty') }} *</label>
              <input v-model.number="item.quantity" type="number" min="1" required class="input-field" />
            </div>

            <div class="md:col-span-2">
              <label class="label-text">{{ t('orders.unitPrice') }} *</label>
              <input v-model="item.unitPrice" type="number" step="0.01" min="0" required class="input-field" />
            </div>

            <div class="md:col-span-2">
              <label class="label-text">{{ t('orders.lineTotal') }}</label>
              <div class="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900">
                {{ formatBDT((Number(item.quantity) || 0) * (Number(item.unitPrice) || 0)) }}
              </div>
            </div>

            <div class="flex justify-end md:col-span-1">
              <button
                type="button"
                class="rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                :disabled="form.items.length === 1"
                @click="removeRow(idx)"
              >
                ✕
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Financials & Courier -->
      <div class="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <!-- Courier & Notes -->
        <div class="card space-y-4 p-5">
          <h2 class="text-sm font-semibold text-slate-900">{{ t('orders.courierInfo') }}</h2>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label class="label-text">{{ t('orders.courierName') }}</label>
              <input v-model="form.courierName" list="courier-suggestions" class="input-field" placeholder="Steadfast / Pathao / RedX" />
              <datalist id="courier-suggestions">
                <option value="Steadfast Courier" />
                <option value="Pathao Courier" />
                <option value="RedX" />
                <option value="Sundarban Courier" />
                <option value="SA Paribahan" />
              </datalist>
            </div>
            <div>
              <label class="label-text">{{ t('orders.trackingId') }}</label>
              <input v-model="form.trackingId" type="text" class="input-field" />
            </div>
          </div>

          <div v-if="!isEdit">
            <label class="label-text">{{ t('orders.orderStatus') }}</label>
            <select v-model="form.orderStatus" class="input-field">
              <option value="PENDING">{{ t('statuses.PENDING') }}</option>
              <option value="CONFIRMED">{{ t('statuses.CONFIRMED') }}</option>
              <option value="PROCESSING">{{ t('statuses.PROCESSING') }}</option>
            </select>
          </div>

          <div>
            <label class="label-text">{{ t('common.note') }}</label>
            <textarea v-model="form.note" rows="3" class="input-field"></textarea>
          </div>
        </div>

        <!-- Totals & Advance Payment -->
        <div class="card space-y-4 p-5">
          <h2 class="text-sm font-semibold text-slate-900">{{ t('orders.totalAmount') }}</h2>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="label-text">{{ t('orders.discount') }}</label>
              <input v-model="form.discount" type="number" step="0.01" min="0" class="input-field" />
            </div>
            <div>
              <label class="label-text">{{ t('orders.deliveryCharge') }}</label>
              <input v-model="form.deliveryCharge" type="number" step="0.01" min="0" class="input-field" />
            </div>
          </div>

          <div v-if="!isEdit" class="grid grid-cols-1 gap-3 border-t border-slate-200 pt-3 sm:grid-cols-2">
            <div>
              <label class="label-text">{{ t('orders.advanceAmount') }}</label>
              <input v-model="form.advanceAmount" type="number" step="0.01" min="0" class="input-field" />
            </div>
            <div>
              <label class="label-text">{{ t('orders.paymentMethod') }}</label>
              <select v-model="form.advancePaymentMethod" class="input-field">
                <option v-for="m in paymentMethods" :key="m" :value="m">{{ t(`paymentMethods.${m}`) }}</option>
              </select>
            </div>
            <div class="sm:col-span-2">
              <label class="label-text">{{ t('orders.transactionId') }}</label>
              <input v-model="form.advanceTransactionId" type="text" class="input-field" placeholder="TrxID..." />
            </div>
          </div>

          <!-- Summary Preview (Server recalculates authoritatively) -->
          <div class="space-y-1.5 rounded-lg bg-slate-50 p-4 text-sm">
            <div class="flex justify-between text-slate-600">
              <span>{{ t('orders.subtotal') }}</span>
              <span>{{ formatBDT(previewSubtotal) }}</span>
            </div>
            <div class="flex justify-between text-slate-600">
              <span>{{ t('orders.discount') }}</span>
              <span>-{{ formatBDT(form.discount) }}</span>
            </div>
            <div class="flex justify-between text-slate-600">
              <span>{{ t('orders.deliveryCharge') }}</span>
              <span>{{ formatBDT(form.deliveryCharge) }}</span>
            </div>
            <div class="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
              <span>{{ t('orders.totalAmount') }}</span>
              <span>{{ formatBDT(previewTotal) }}</span>
            </div>
            <div v-if="!isEdit" class="flex justify-between text-emerald-700">
              <span>{{ t('orders.advanceAmount') }}</span>
              <span>{{ formatBDT(form.advanceAmount) }}</span>
            </div>
            <div class="flex justify-between font-bold text-rose-700">
              <span>{{ t('orders.dueAmount') }}</span>
              <span>{{ formatBDT(previewDue) }}</span>
            </div>
          </div>

          <div class="flex justify-end gap-3 pt-2">
            <RouterLink to="/orders" class="btn-secondary">{{ t('common.cancel') }}</RouterLink>
            <button type="submit" class="btn-primary" :disabled="saving">
              {{ saving ? t('common.saving') : t('common.save') }}
            </button>
          </div>
        </div>
      </div>
    </form>

    <!-- Quick Add Customer Modal -->
    <div
      v-if="quickCustomerOpen"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <div class="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <h3 class="text-base font-semibold text-slate-900">{{ t('customers.addTitle') }}</h3>
        <form class="mt-4 space-y-3" @submit.prevent="handleQuickAddCustomer">
          <div>
            <label class="label-text">{{ t('customers.name') }} *</label>
            <input v-model="quickCustomer.name" type="text" required class="input-field" />
          </div>
          <div>
            <label class="label-text">{{ t('customers.phone') }} *</label>
            <input v-model="quickCustomer.phone" type="text" required class="input-field" placeholder="017XXXXXXXX" />
          </div>
          <div>
            <label class="label-text">{{ t('customers.address') }}</label>
            <textarea v-model="quickCustomer.address" rows="2" class="input-field"></textarea>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="label-text">{{ t('customers.district') }}</label>
              <input v-model="quickCustomer.district" type="text" class="input-field" placeholder="Dhaka" />
            </div>
            <div>
              <label class="label-text">{{ t('customers.area') }}</label>
              <input v-model="quickCustomer.area" type="text" class="input-field" />
            </div>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" class="btn-secondary" @click="quickCustomerOpen = false">{{ t('common.cancel') }}</button>
            <button type="submit" class="btn-primary">{{ t('common.save') }}</button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api, getApiErrorMessage } from '@/services/api.js';
import { useUiStore } from '@/stores/ui.js';
import { useI18n } from '@/i18n/index.js';
import { formatBDT, toInputDate } from '@/composables/useFormat.js';
import LoadingSpinner from '@/components/LoadingSpinner.vue';

const route = useRoute();
const router = useRouter();
const ui = useUiStore();
const { t } = useI18n();

const isEdit = computed(() => Boolean(route.params.id));
const loading = ref(true);
const saving = ref(false);
const customers = ref([]);
const products = ref([]);
const existingPaid = ref(0);

const paymentMethods = ['CASH', 'BKASH', 'NAGAD', 'ROCKET', 'BANK', 'COD', 'OTHER'];

const form = reactive({
  customerId: '',
  orderDate: toInputDate(),
  items: [{ isCustom: false, productId: '', productName: '', quantity: 1, unitPrice: 0 }],
  discount: 0,
  deliveryCharge: 60,
  advanceAmount: 0,
  advancePaymentMethod: 'BKASH',
  advanceTransactionId: '',
  orderStatus: 'PENDING',
  courierName: '',
  trackingId: '',
  note: '',
});

const quickCustomerOpen = ref(false);
const quickCustomer = reactive({ name: '', phone: '', address: '', district: '', area: '' });

const previewSubtotal = computed(() =>
  form.items.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0), 0)
);
const previewTotal = computed(() =>
  Math.max(0, previewSubtotal.value - (Number(form.discount) || 0) + (Number(form.deliveryCharge) || 0))
);
const previewDue = computed(() => {
  const paid = isEdit.value ? existingPaid.value : Number(form.advanceAmount) || 0;
  return Math.max(0, previewTotal.value - paid);
});

function addCatalogRow() {
  form.items.push({ isCustom: false, productId: '', variantId: '', productName: '', quantity: 1, unitPrice: 0 });
}

function addCustomRow() {
  form.items.push({ isCustom: true, productId: '', variantId: '', productName: '', quantity: 1, unitPrice: 0 });
}

function removeRow(idx) {
  if (form.items.length > 1) form.items.splice(idx, 1);
}

function getProductVariants(productId) {
  const prod = products.value.find((p) => String(p.id) === String(productId));
  return prod?.variants || [];
}

function onProductSelect(item) {
  const prod = products.value.find((p) => String(p.id) === String(item.productId));
  item.variantId = '';
  if (prod) {
    item.productName = prod.productName;
    item.unitPrice = Number(prod.price);
  }
}

function onVariantSelect(item) {
  const variants = getProductVariants(item.productId);
  const v = variants.find((vr) => String(vr.id) === String(item.variantId));
  if (v && v.price != null) {
    item.unitPrice = Number(v.price);
  }
}

async function handleQuickAddCustomer() {
  try {
    const { data } = await api.post('/customers', quickCustomer);
    const created = data.data;
    customers.value.unshift(created);
    form.customerId = String(created.id);
    quickCustomerOpen.value = false;
    Object.assign(quickCustomer, { name: '', phone: '', address: '', district: '', area: '' });
    ui.notify('Customer added');
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  }
}

async function loadData() {
  loading.value = true;
  try {
    const [custRes, prodRes] = await Promise.all([
      api.get('/customers', { params: { limit: 100 } }),
      api.get('/products', { params: { limit: 100 } }),
    ]);
    customers.value = custRes.data.data || [];
    products.value = prodRes.data.data || [];

    if (isEdit.value) {
      const { data } = await api.get(`/orders/${route.params.id}`);
      const o = data.data;
      form.customerId = String(o.customerId);
      form.orderDate = toInputDate(o.orderDate);
      form.discount = Number(o.discount);
      form.deliveryCharge = Number(o.deliveryCharge);
      form.courierName = o.courierName || '';
      form.trackingId = o.trackingId || '';
      form.note = o.note || '';
      existingPaid.value = Number(o.advanceAmount || 0);
      form.items = o.items.map((i) => ({
        isCustom: !i.productId,
        productId: i.productId ? String(i.productId) : '',
        variantId: i.variantId ? String(i.variantId) : '',
        productName: i.productName,
        quantity: i.quantity,
        unitPrice: Number(i.unitPrice),
      }));
    }
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    loading.value = false;
  }
}

async function handleSubmit() {
  saving.value = true;
  try {
    const itemsPayload = form.items.map((item) => ({
      productId: item.isCustom ? null : item.productId || null,
      variantId: item.isCustom ? null : item.variantId || null,
      productName: item.productName || undefined,
      quantity: Number(item.quantity),
      unitPrice: Number(item.unitPrice).toFixed(2),
    }));

    if (isEdit.value) {
      await api.put(`/orders/${route.params.id}`, {
        customerId: form.customerId,
        orderDate: form.orderDate,
        items: itemsPayload,
        discount: Number(form.discount || 0).toFixed(2),
        deliveryCharge: Number(form.deliveryCharge || 0).toFixed(2),
        courierName: form.courierName || null,
        trackingId: form.trackingId || null,
        note: form.note || null,
      });
      ui.notify('Order updated');
      router.push(`/orders/${route.params.id}`);
    } else {
      const { data } = await api.post('/orders', {
        customerId: form.customerId,
        orderDate: form.orderDate,
        items: itemsPayload,
        discount: Number(form.discount || 0).toFixed(2),
        deliveryCharge: Number(form.deliveryCharge || 0).toFixed(2),
        advanceAmount: Number(form.advanceAmount || 0).toFixed(2),
        advancePaymentMethod: form.advancePaymentMethod,
        advanceTransactionId: form.advanceTransactionId || null,
        orderStatus: form.orderStatus,
        courierName: form.courierName || null,
        trackingId: form.trackingId || null,
        note: form.note || null,
      });
      ui.notify('Order created');
      router.push(`/orders/${data.data.id}`);
    }
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    saving.value = false;
  }
}

onMounted(loadData);
</script>
