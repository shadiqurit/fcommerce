import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth.js';

const routes = [
  {
    path: '/login',
    name: 'login',
    component: () => import('@/pages/LoginPage.vue'),
    meta: { guest: true },
  },
  {
    path: '/register',
    name: 'register',
    component: () => import('@/pages/RegisterPage.vue'),
    meta: { guest: true },
  },
  {
    path: '/',
    component: () => import('@/layouts/AppLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      { path: '', name: 'dashboard', component: () => import('@/pages/DashboardPage.vue') },
      { path: 'orders', name: 'orders', component: () => import('@/pages/OrderListPage.vue') },
      { path: 'orders/new', name: 'order-create', component: () => import('@/pages/OrderFormPage.vue') },
      { path: 'orders/:id', name: 'order-detail', component: () => import('@/pages/OrderDetailPage.vue') },
      { path: 'orders/:id/edit', name: 'order-edit', component: () => import('@/pages/OrderFormPage.vue') },
      { path: 'orders/:id/invoice', name: 'order-invoice', component: () => import('@/pages/InvoicePreviewPage.vue') },
      { path: 'products', name: 'products', component: () => import('@/pages/ProductListPage.vue') },
      { path: 'products/new', name: 'product-create', component: () => import('@/pages/ProductFormPage.vue') },
      { path: 'products/:id/edit', name: 'product-edit', component: () => import('@/pages/ProductFormPage.vue') },
      { path: 'customers', name: 'customers', component: () => import('@/pages/CustomerListPage.vue') },
      { path: 'customers/new', name: 'customer-create', component: () => import('@/pages/CustomerFormPage.vue') },
      { path: 'customers/:id', name: 'customer-detail', component: () => import('@/pages/CustomerDetailPage.vue') },
      { path: 'customers/:id/edit', name: 'customer-edit', component: () => import('@/pages/CustomerFormPage.vue') },
      { path: 'payments', name: 'payments', component: () => import('@/pages/PaymentsPage.vue') },
      { path: 'inventory', name: 'inventory', component: () => import('@/pages/InventoryPage.vue') },
      { path: 'expenses', name: 'expenses', component: () => import('@/pages/ExpensesPage.vue') },
      { path: 'reports', name: 'reports', component: () => import('@/pages/ReportsPage.vue') },
      { path: 'settings', name: 'settings', component: () => import('@/pages/ShopSettingsPage.vue') },
      {
        path: 'admin',
        name: 'admin',
        component: () => import('@/pages/AdminDashboardPage.vue'),
        meta: { requiresSuperAdmin: true },
      },
      { path: 'profile', name: 'profile', component: () => import('@/pages/ProfilePage.vue') },
    ],
  },
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();
  if (!auth.initialized && auth.token) {
    await auth.fetchMe();
  }

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }

  if (to.meta.guest && auth.isAuthenticated) {
    return { name: 'dashboard' };
  }

  if (to.meta.requiresSuperAdmin && !auth.user?.isSuperAdmin) {
    return { name: 'dashboard' };
  }

  return true;
});

export default router;
