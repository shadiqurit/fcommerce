<template>
  <div class="min-h-screen bg-slate-50">
    <!-- Mobile sidebar backdrop -->
    <div
      v-if="mobileMenuOpen"
      class="no-print fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
      @click="mobileMenuOpen = false"
    ></div>

    <!-- Sidebar -->
    <aside
      class="no-print fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:translate-x-0"
      :class="mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'"
    >
      <div class="flex h-16 items-center justify-between border-b border-slate-200 px-5">
        <RouterLink to="/" class="flex items-center gap-2.5">
          <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-sm font-bold text-white">
            P
          </div>
          <span class="text-base font-bold text-slate-900">{{ t('appName') }}</span>
        </RouterLink>
        <button type="button" class="text-slate-500 lg:hidden" @click="mobileMenuOpen = false">
          <X class="h-5 w-5" />
        </button>
      </div>

      <!-- Shop Switcher -->
      <div class="border-b border-slate-200 p-4">
        <label class="label-text">{{ t('common.activeShop') }}</label>
        <select
          v-if="auth.shops.length"
          :value="auth.activeShop?.id"
          class="input-field py-1.5 text-xs font-medium"
          @change="handleSwitchShop($event.target.value)"
        >
          <option v-for="shop in auth.shops" :key="shop.id" :value="shop.id">
            {{ shop.shopName }}
          </option>
        </select>
        <RouterLink v-else to="/settings" class="btn-primary mt-1 w-full text-xs">
          {{ t('common.createShop') }}
        </RouterLink>
      </div>

      <!-- Nav Links -->
      <nav class="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <RouterLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors"
          :class="
            isActive(item.to)
              ? 'bg-emerald-50 text-emerald-700'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          "
          @click="mobileMenuOpen = false"
        >
          <component :is="item.icon" class="h-4 w-4 shrink-0" />
          <span>{{ t(item.labelKey) }}</span>
        </RouterLink>

        <RouterLink
          v-if="auth.user?.isSuperAdmin"
          to="/admin"
          class="mt-3 flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-sm font-semibold text-amber-800 transition-colors hover:bg-amber-100"
          :class="isActive('/admin') ? 'ring-1 ring-amber-400' : ''"
          @click="mobileMenuOpen = false"
        >
          <ShieldCheck class="h-4 w-4 shrink-0" />
          <span>{{ t('nav.superAdmin') }}</span>
        </RouterLink>
      </nav>

      <!-- User Footer -->
      <div class="border-t border-slate-200 p-3">
        <RouterLink
          to="/profile"
          class="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-100"
          @click="mobileMenuOpen = false"
        >
          <User class="h-4 w-4 text-slate-500" />
          <div class="min-w-0 flex-1">
            <p class="truncate font-medium text-slate-900">{{ auth.user?.name }}</p>
            <p class="truncate text-xs text-slate-500">{{ auth.user?.email }}</p>
          </div>
        </RouterLink>
        <button
          type="button"
          class="mt-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50"
          @click="handleLogout"
        >
          <LogOut class="h-4 w-4" />
          <span>{{ t('nav.logout') }}</span>
        </button>
      </div>
    </aside>

    <!-- Main Wrapper -->
    <div class="lg:pl-64">
      <!-- Top Bar -->
      <header class="no-print sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:px-6">
        <div class="flex items-center gap-3">
          <button
            type="button"
            class="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            @click="mobileMenuOpen = true"
          >
            <Menu class="h-5 w-5" />
          </button>
          <div v-if="auth.activeShop" class="hidden sm:block">
            <p class="text-sm font-semibold text-slate-900">{{ auth.activeShop.shopName }}</p>
            <p v-if="auth.activeShop.facebookPageName" class="text-xs text-slate-500">
              {{ auth.activeShop.facebookPageName }}
            </p>
          </div>
        </div>

        <div class="flex items-center gap-3">
          <RouterLink to="/orders/new" class="btn-primary px-3 py-1.5 text-xs">
            <Plus class="h-4 w-4" />
            <span>{{ t('dashboard.newOrder') }}</span>
          </RouterLink>

          <!-- Language Switcher -->
          <div class="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-medium">
            <button
              type="button"
              class="rounded-md px-2.5 py-1 transition-colors"
              :class="locale === 'en' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'"
              @click="setLocale('en')"
            >
              EN
            </button>
            <button
              type="button"
              class="rounded-md px-2.5 py-1 transition-colors"
              :class="locale === 'bn' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'"
              @click="setLocale('bn')"
            >
              বাংলা
            </button>
          </div>
        </div>
      </header>

      <!-- Page Content -->
      <main class="p-4 lg:p-6">
        <div
          v-if="isSubscriptionBlocked && route.path !== '/admin'"
          class="no-print mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
        >
          {{ t('admin.expiredBanner') }}
        </div>
        <RouterView :key="shopViewKey" />
      </main>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  LayoutDashboard,
  ShoppingBag,
  Package,
  Users,
  CreditCard,
  Boxes,
  Receipt,
  BarChart3,
  Settings,
  ShieldCheck,
  User,
  LogOut,
  Menu,
  X,
  Plus,
} from 'lucide-vue-next';
import { useAuthStore } from '@/stores/auth.js';
import { useUiStore } from '@/stores/ui.js';
import { useI18n } from '@/i18n/index.js';
import { getApiErrorMessage } from '@/services/api.js';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const ui = useUiStore();
const { t, locale, setLocale } = useI18n();

const mobileMenuOpen = ref(false);
const shopViewKey = computed(() => `${auth.activeShop?.id || 'none'}`);
const isSubscriptionBlocked = computed(() => {
  const sub = auth.activeShop?.subscription;
  if (!sub) return false;
  if (['EXPIRED', 'CANCELLED'].includes(sub.status)) return true;
  if (sub.expiresAt && new Date(sub.expiresAt).getTime() < Date.now()) return true;
  return false;
});

const navItems = [
  { to: '/', labelKey: 'nav.dashboard', icon: LayoutDashboard },
  { to: '/orders', labelKey: 'nav.orders', icon: ShoppingBag },
  { to: '/products', labelKey: 'nav.products', icon: Package },
  { to: '/customers', labelKey: 'nav.customers', icon: Users },
  { to: '/payments', labelKey: 'nav.payments', icon: CreditCard },
  { to: '/inventory', labelKey: 'nav.inventory', icon: Boxes },
  { to: '/expenses', labelKey: 'nav.expenses', icon: Receipt },
  { to: '/reports', labelKey: 'nav.reports', icon: BarChart3 },
  { to: '/settings', labelKey: 'nav.settings', icon: Settings },
];

function isActive(path) {
  if (path === '/') return route.path === '/';
  return route.path.startsWith(path);
}

async function handleSwitchShop(shopId) {
  try {
    await auth.switchShop(shopId);
    ui.notify(`${t('common.activeShop')}: ${auth.activeShop?.shopName}`);
  } catch (err) {
    ui.notify(getApiErrorMessage(err), 'error');
  }
}

async function handleLogout() {
  await auth.logout();
  router.push('/login');
}
</script>
