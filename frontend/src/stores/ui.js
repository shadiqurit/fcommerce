import { defineStore } from 'pinia';
import { ref } from 'vue';

let toastCounter = 0;

export const useUiStore = defineStore('ui', () => {
  const toasts = ref([]);
  const confirmState = ref({
    open: false,
    title: '',
    message: '',
    confirmText: 'Confirm',
    danger: false,
    resolve: null,
  });

  function notify(message, type = 'success', duration = 3500) {
    const id = ++toastCounter;
    toasts.value.push({ id, message, type });
    setTimeout(() => {
      toasts.value = toasts.value.filter((t) => t.id !== id);
    }, duration);
  }

  function dismissToast(id) {
    toasts.value = toasts.value.filter((t) => t.id !== id);
  }

  function confirm({ title = 'Confirm Action', message, confirmText = 'Confirm', danger = false }) {
    return new Promise((resolve) => {
      confirmState.value = {
        open: true,
        title,
        message,
        confirmText,
        danger,
        resolve,
      };
    });
  }

  function resolveConfirm(value) {
    const resolver = confirmState.value.resolve;
    confirmState.value.open = false;
    confirmState.value.resolve = null;
    if (resolver) resolver(value);
  }

  return {
    toasts,
    confirmState,
    notify,
    dismissToast,
    confirm,
    resolveConfirm,
  };
});
