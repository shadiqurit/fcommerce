import axios from 'axios';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';

export const api = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('picof_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const activeShopId = localStorage.getItem('picof_active_shop_id');
  if (activeShopId) {
    config.headers['X-Shop-Id'] = activeShopId;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !error.config?.url?.includes('/auth/login')) {
      localStorage.removeItem('picof_token');
      localStorage.removeItem('picof_active_shop_id');
      if (window.location.pathname !== '/login' && window.location.pathname !== '/register') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export function getApiErrorMessage(err, fallback = 'Something went wrong') {
  const data = err?.response?.data;
  if (data?.errors?.length) {
    return data.errors.map((e) => `${e.field ? `${e.field}: ` : ''}${e.message}`).join('; ');
  }
  return data?.message || err?.message || fallback;
}
