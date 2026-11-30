export const PLAN_RANK = {
  FREE: 0,
  FREE_MVP: 0,
  STARTER: 1,
  PRO: 2,
  ENTERPRISE: 3,
};

export const PLAN_CATALOG = {
  FREE: {
    code: 'FREE',
    name: 'Free',
    maxShops: 1,
    maxProducts: 25,
    maxMonthlyOrders: 50,
    features: {
      reports: false,
      expenses: true,
      thermalInvoice: true,
    },
  },
  STARTER: {
    code: 'STARTER',
    name: 'Starter',
    maxShops: 1,
    maxProducts: 500,
    maxMonthlyOrders: 1000,
    features: {
      reports: true,
      expenses: true,
      thermalInvoice: true,
    },
  },
  PRO: {
    code: 'PRO',
    name: 'Pro',
    maxShops: 10,
    maxProducts: null, // Unlimited
    maxMonthlyOrders: null, // Unlimited
    features: {
      reports: true,
      expenses: true,
      thermalInvoice: true,
    },
  },
  ENTERPRISE: {
    code: 'ENTERPRISE',
    name: 'Enterprise',
    maxShops: null, // Unlimited
    maxProducts: null, // Unlimited
    maxMonthlyOrders: null, // Unlimited
    features: {
      reports: true,
      expenses: true,
      thermalInvoice: true,
    },
  },
};

export function normalizePlanCode(planName) {
  const upper = String(planName || 'FREE').toUpperCase();
  if (upper === 'FREE_MVP') return 'FREE';
  if (PLAN_CATALOG[upper]) return upper;
  return 'FREE';
}

export function getPlanConfig(planName) {
  return PLAN_CATALOG[normalizePlanCode(planName)];
}

export function isSubscriptionActive(sub) {
  if (!sub) return false;
  if (['EXPIRED', 'CANCELLED'].includes(sub.status)) return false;
  if (sub.expiresAt && new Date(sub.expiresAt).getTime() < Date.now()) return false;
  return true;
}

export function getHighestPlanFromSubscriptions(subscriptions = []) {
  let best = PLAN_CATALOG.FREE;
  for (const sub of subscriptions) {
    if (!isSubscriptionActive(sub)) continue;
    const candidate = getPlanConfig(sub.planName);
    if (PLAN_RANK[candidate.code] > PLAN_RANK[best.code]) {
      best = candidate;
    }
  }
  return best;
}
