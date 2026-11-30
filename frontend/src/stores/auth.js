import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { api } from '@/services/api.js';

export const useAuthStore = defineStore('auth', () => {
  const token = ref(localStorage.getItem('picof_token') || null);
  const user = ref(null);
  const shops = ref([]);
  const activeShop = ref(null);
  const accountPlan = ref(null);
  const initialized = ref(false);

  const isAuthenticated = computed(() => Boolean(token.value));

  function applySession(data) {
    if (data.token) {
      token.value = data.token;
      localStorage.setItem('picof_token', data.token);
    }
    user.value = data.user || null;
    shops.value = data.shops || [];
    activeShop.value = data.activeShop || shops.value[0] || null;
    accountPlan.value = data.accountPlan || null;
    if (activeShop.value?.id) {
      localStorage.setItem('picof_active_shop_id', String(activeShop.value.id));
    } else {
      localStorage.removeItem('picof_active_shop_id');
    }
    initialized.value = true;
  }

  async function fetchMe() {
    if (!token.value) {
      initialized.value = true;
      return null;
    }
    try {
      const { data } = await api.get('/auth/me');
      applySession(data.data);
      return data.data;
    } catch {
      logoutLocal();
      return null;
    }
  }

  async function login(credentials) {
    const { data } = await api.post('/auth/login', credentials);
    applySession(data.data);
    return data.data;
  }

  async function register(payload) {
    const { data } = await api.post('/auth/register', payload);
    applySession(data.data);
    return data.data;
  }

  async function switchShop(shopId) {
    const { data } = await api.post(`/shops/${shopId}/switch`);
    activeShop.value = data.data;
    localStorage.setItem('picof_active_shop_id', String(data.data.id));
    return data.data;
  }

  async function refreshShops() {
    const { data } = await api.get('/shops');
    shops.value = data.data || [];
    if (activeShop.value) {
      const updated = shops.value.find((s) => String(s.id) === String(activeShop.value.id));
      if (updated) activeShop.value = updated;
    } else if (shops.value.length) {
      activeShop.value = shops.value[0];
      localStorage.setItem('picof_active_shop_id', String(activeShop.value.id));
    }
  }

  function logoutLocal() {
    token.value = null;
    user.value = null;
    shops.value = [];
    activeShop.value = null;
    accountPlan.value = null;
    initialized.value = true;
    localStorage.removeItem('picof_token');
    localStorage.removeItem('picof_active_shop_id');
  }

  async function logout() {
    try {
      if (token.value) await api.post('/auth/logout');
    } catch {
      // ignore
    } finally {
      logoutLocal();
    }
  }

  return {
    token,
    user,
    shops,
    activeShop,
    accountPlan,
    initialized,
    isAuthenticated,
    fetchMe,
    login,
    register,
    switchShop,
    refreshShops,
    logout,
    applySession,
  };
});
