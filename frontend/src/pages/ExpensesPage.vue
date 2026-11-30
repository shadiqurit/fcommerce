<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-xl font-bold text-slate-900">{{ t('expenses.title') }}</h1>
        <p class="text-sm text-slate-500">{{ t('expenses.subtitle') }}</p>
      </div>
      <div v-if="meta" class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm">
        <span class="text-slate-500">{{ t('expenses.totalExpenses') }}:</span>
        <span class="ml-2 font-bold text-rose-700">{{ formatBDT(meta.totalAmount) }}</span>
      </div>
    </div>

    <!-- Add / Edit Expense Form -->
    <div class="card p-5">
      <h2 class="text-sm font-semibold text-slate-900">
        {{ editingId ? t('expenses.editExpense') : t('expenses.addExpense') }}
      </h2>
      <form class="mt-4 grid grid-cols-1 gap-3 md:grid-cols-5 md:items-end" @submit.prevent="handleSubmit">
        <div>
          <label class="label-text">{{ t('expenses.expenseTitle') }} *</label>
          <input v-model="form.expenseTitle" type="text" required class="input-field" placeholder="Facebook Boosting" />
        </div>
        <div>
          <label class="label-text">{{ t('expenses.category') }} *</label>
          <input v-model="form.category" list="expense-cats" required class="input-field" placeholder="Marketing" />
          <datalist id="expense-cats">
            <option value="Marketing / Ads" />
            <option value="Packaging" />
            <option value="Delivery / Courier" />
            <option value="Product Purchase" />
            <option value="Salary" />
            <option value="Rent & Utilities" />
            <option value="Other" />
          </datalist>
        </div>
        <div>
          <label class="label-text">{{ t('common.amount') }} (৳) *</label>
          <input v-model="form.amount" type="number" step="0.01" min="0.01" required class="input-field" />
        </div>
        <div>
          <label class="label-text">{{ t('expenses.expenseDate') }}</label>
          <input v-model="form.expenseDate" type="date" class="input-field" />
        </div>
        <div class="flex gap-2">
          <button type="submit" class="btn-primary flex-1" :disabled="saving">
            {{ saving ? t('common.saving') : t('common.save') }}
          </button>
          <button v-if="editingId" type="button" class="btn-secondary" @click="cancelEdit">
            {{ t('common.cancel') }}
          </button>
        </div>
        <div class="md:col-span-5">
          <input v-model="form.note" type="text" class="input-field" :placeholder="t('common.note')" />
        </div>
      </form>
    </div>

    <!-- Expense List -->
    <div class="card overflow-hidden">
      <LoadingSpinner v-if="loading" />
      <div v-else-if="expenses.length" class="overflow-x-auto">
        <table class="w-full text-left text-sm">
          <thead class="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
            <tr>
              <th class="px-4 py-3">{{ t('expenses.expenseDate') }}</th>
              <th class="px-4 py-3">{{ t('expenses.expenseTitle') }}</th>
              <th class="px-4 py-3">{{ t('expenses.category') }}</th>
              <th class="px-4 py-3">{{ t('common.note') }}</th>
              <th class="px-4 py-3 text-right">{{ t('common.amount') }}</th>
              <th class="px-4 py-3 text-right">{{ t('common.actions') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="e in expenses" :key="e.id" class="hover:bg-slate-50">
              <td class="px-4 py-3 text-xs text-slate-600">{{ formatDate(e.expenseDate) }}</td>
              <td class="px-4 py-3 font-medium text-slate-900">{{ e.expenseTitle }}</td>
              <td class="px-4 py-3">
                <span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-700">{{ e.category }}</span>
              </td>
              <td class="px-4 py-3 text-xs text-slate-500">{{ e.note || '—' }}</td>
              <td class="px-4 py-3 text-right font-semibold text-rose-700">{{ formatBDT(e.amount) }}</td>
              <td class="px-4 py-3 text-right">
                <div class="inline-flex gap-3 text-xs font-medium">
                  <button type="button" class="text-emerald-700 hover:underline" @click="startEdit(e)">
                    {{ t('common.edit') }}
                  </button>
                  <button type="button" class="text-rose-600 hover:underline" @click="handleDelete(e)">
                    {{ t('common.delete') }}
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
        <PaginationBar :meta="meta" @change="fetchExpenses" />
      </div>
      <EmptyState v-else />
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue';
import { api, getApiErrorMessage } from '@/services/api.js';
import { useUiStore } from '@/stores/ui.js';
import { useI18n } from '@/i18n/index.js';
import { formatBDT, formatDate, toInputDate } from '@/composables/useFormat.js';
import LoadingSpinner from '@/components/LoadingSpinner.vue';
import EmptyState from '@/components/EmptyState.vue';
import PaginationBar from '@/components/PaginationBar.vue';

const ui = useUiStore();
const { t } = useI18n();

const expenses = ref([]);
const meta = ref(null);
const loading = ref(true);
const saving = ref(false);
const editingId = ref(null);

const form = reactive({
  expenseTitle: '',
  category: 'Marketing / Ads',
  amount: '',
  expenseDate: toInputDate(),
  note: '',
});

async function fetchExpenses(page = 1) {
  loading.value = true;
  try {
    const { data } = await api.get('/expenses', { params: { page } });
    expenses.value = data.data || [];
    meta.value = data.meta || null;
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    loading.value = false;
  }
}

function startEdit(e) {
  editingId.value = e.id;
  form.expenseTitle = e.expenseTitle;
  form.category = e.category;
  form.amount = e.amount;
  form.expenseDate = toInputDate(e.expenseDate);
  form.note = e.note || '';
}

function cancelEdit() {
  editingId.value = null;
  form.expenseTitle = '';
  form.category = 'Marketing / Ads';
  form.amount = '';
  form.expenseDate = toInputDate();
  form.note = '';
}

async function handleSubmit() {
  saving.value = true;
  try {
    if (editingId.value) {
      await api.put(`/expenses/${editingId.value}`, form);
      ui.notify('Expense updated');
    } else {
      await api.post('/expenses', form);
      ui.notify('Expense added');
    }
    cancelEdit();
    await fetchExpenses(1);
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  } finally {
    saving.value = false;
  }
}

async function handleDelete(e) {
  const ok = await ui.confirm({
    title: t('common.delete'),
    message: t('expenses.deleteConfirm'),
    confirmText: t('common.delete'),
    danger: true,
  });
  if (!ok) return;
  try {
    await api.delete(`/expenses/${e.id}`);
    ui.notify('Expense deleted');
    await fetchExpenses(meta.value?.page || 1);
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  }
}

onMounted(() => fetchExpenses(1));
</script>
