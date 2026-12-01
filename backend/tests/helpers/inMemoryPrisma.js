import { fromPaisa, toPaisa } from '../../src/utils/money.js';

/**
 * Lightweight faithful in-memory Prisma adapter for automated API & tenant-isolation tests
 * when a live MySQL server password is not configured in CI/local env.
 */
class DecimalValue {
  constructor(val) {
    this.str = fromPaisa(toPaisa(val));
  }
  toFixed(digits = 2) {
    return Number(this.str).toFixed(digits);
  }
  toString() {
    return this.str;
  }
}

function matchesWhere(row, where, store) {
  if (!where) return true;
  for (const [key, cond] of Object.entries(where)) {
    if (key === 'OR') {
      if (!cond.some((sub) => matchesWhere(row, sub, store))) return false;
      continue;
    }
    if (key === 'AND') {
      if (!cond.every((sub) => matchesWhere(row, sub, store))) return false;
      continue;
    }
    if (key === 'shopId_userId') {
      if (row.shopId !== cond.shopId || row.userId !== cond.userId) return false;
      continue;
    }
    if (key === 'shopId_sequenceType') {
      if (row.shopId !== cond.shopId || row.sequenceType !== cond.sequenceType) return false;
      continue;
    }
    // Relation filters (e.g. order: { shopId, ... } or customer: { name: { contains } })
    if (key === 'customer' && row.customerId !== undefined) {
      const cust = store.customers.find((c) => c.id === row.customerId);
      if (!cust || !matchesWhere(cust, cond, store)) return false;
      continue;
    }
    if (key === 'order' && row.orderId !== undefined) {
      const ord = store.orders.find((o) => o.id === row.orderId);
      if (!ord || !matchesWhere(ord, cond, store)) return false;
      continue;
    }

    const val = row[key];
    if (cond && typeof cond === 'object' && !(cond instanceof Date) && !(cond instanceof DecimalValue)) {
      if ('in' in cond && !cond.in.includes(val)) return false;
      if ('notIn' in cond && cond.notIn.includes(val)) return false;
      if ('gte' in cond) {
        const a = val instanceof Date ? val.getTime() : Number(val);
        const b = cond.gte instanceof Date ? cond.gte.getTime() : Number(cond.gte);
        if (!(a >= b)) return false;
      }
      if ('lte' in cond) {
        const a = val instanceof Date ? val.getTime() : Number(val);
        const b = cond.lte instanceof Date ? cond.lte.getTime() : Number(cond.lte);
        if (!(a <= b)) return false;
      }
      if ('contains' in cond) {
        if (!String(val || '').toLowerCase().includes(String(cond.contains).toLowerCase())) return false;
      }
    } else {
      const normVal = val instanceof DecimalValue ? val.toString() : val;
      const normCond = cond instanceof DecimalValue ? cond.toString() : cond;
      if (normVal !== normCond) {
        return false;
      }
    }
  }
  return true;
}

export function createInMemoryPrisma() {
  const store = {
    users: [],
    shops: [],
    shopMembers: [],
    shopSequences: [],
    customers: [],
    products: [],
    productVariants: [],
    orders: [],
    orderItems: [],
    orderStatusHistory: [],
    payments: [],
    expenses: [],
    inventoryMovements: [],
    subscriptions: [],
    auditLogs: [],
  };
  const counters = {};
  const nextId = (table) => {
    counters[table] = (counters[table] || 0n) + 1n;
    return counters[table];
  };

  function applyIncludeAndSelect(table, row, { include, select } = {}) {
    if (!row) return null;
    const copy = { ...row };
    if (include) {
      if (table === 'shopMembers' && include.shop) {
        copy.shop = store.shops.find((s) => s.id === row.shopId) || null;
      }
      if (table === 'customers' && include.orders) {
        let orders = store.orders.filter((o) => o.customerId === row.id);
        if (include.orders.where) {
          orders = orders.filter((o) => matchesWhere(o, include.orders.where, store));
        }
        copy.orders = orders;
      }
      if (table === 'orders') {
        if (include.customer) copy.customer = store.customers.find((c) => c.id === row.customerId) || null;
        if (include.items) copy.items = store.orderItems.filter((i) => i.orderId === row.id);
        if (include.payments) copy.payments = store.payments.filter((p) => p.orderId === row.id);
        if (include._count) {
          copy._count = { payments: store.payments.filter((p) => p.orderId === row.id).length };
        }
      }
      if (table === 'payments' && include.order) {
        const ord = store.orders.find((o) => o.id === row.orderId) || null;
        copy.order = ord
          ? {
              ...ord,
              customer: store.customers.find((c) => c.id === ord.customerId) || null,
            }
          : null;
      }
      if (table === 'inventoryMovements' && include.product) {
        copy.product = store.products.find((p) => p.id === row.productId) || null;
      }
    }
    if (select) {
      const out = {};
      for (const k of Object.keys(select)) {
        if (select[k]) out[k] = copy[k];
      }
      return out;
    }
    return copy;
  }

  function makeModel(table, decimalFields = []) {
    const wrapDecimals = (obj) => {
      const out = { ...obj };
      for (const f of decimalFields) {
        if (out[f] !== null && out[f] !== undefined) {
          out[f] = new DecimalValue(out[f]);
        }
      }
      return out;
    };

    return {
      async findUnique({ where, include, select } = {}) {
        const found = store[table].find((r) => matchesWhere(r, where, store));
        return applyIncludeAndSelect(table, found, { include, select });
      },
      async findFirst({ where, include, select } = {}) {
        const found = store[table].find((r) => matchesWhere(r, where, store));
        return applyIncludeAndSelect(table, found, { include, select });
      },
      async findMany({ where, include, select, skip = 0, take } = {}) {
        let rows = store[table].filter((r) => matchesWhere(r, where, store));
        if (skip) rows = rows.slice(skip);
        if (take !== undefined) rows = rows.slice(0, take);
        return rows.map((r) => applyIncludeAndSelect(table, r, { include, select }));
      },
      async count({ where } = {}) {
        return store[table].filter((r) => matchesWhere(r, where, store)).length;
      },
      async create({ data, include, select } = {}) {
        const now = new Date();
        const nestedItems = data.items?.create;
        const clean = { ...data };
        delete clean.items;

        const row = wrapDecimals({
          id: nextId(table),
          createdAt: now,
          updatedAt: now,
          ...(table === 'shops' ? { lowStockThreshold: 5, stockDeductionRule: 'ON_CONFIRM', currency: 'BDT' } : {}),
          ...(table === 'products' ? { stockQuantity: 0, isActive: true } : {}),
          ...clean,
        });
        store[table].push(row);

        if (table === 'orders' && Array.isArray(nestedItems)) {
          for (const item of nestedItems) {
            store.orderItems.push({
              id: nextId('orderItems'),
              orderId: row.id,
              ...item,
              unitPrice: new DecimalValue(item.unitPrice),
              totalPrice: new DecimalValue(item.totalPrice),
            });
          }
        }
        return applyIncludeAndSelect(table, row, { include, select });
      },
      async createMany({ data }) {
        for (const item of data) {
          store[table].push(wrapDecimals({ id: nextId(table), ...item }));
        }
        return { count: data.length };
      },
      async update({ where, data, include, select } = {}) {
        const row = store[table].find((r) => matchesWhere(r, where, store));
        if (!row) {
          const e = new Error('Record not found');
          e.code = 'P2025';
          throw e;
        }
        for (const [k, v] of Object.entries(data)) {
          if (v && typeof v === 'object' && 'increment' in v) {
            row[k] = typeof row[k] === 'bigint' ? row[k] + BigInt(v.increment) : Number(row[k]) + Number(v.increment);
          } else if (v && typeof v === 'object' && 'decrement' in v) {
            row[k] = typeof row[k] === 'bigint' ? row[k] - BigInt(v.decrement) : Number(row[k]) - Number(v.decrement);
          } else if (decimalFields.includes(k) && v !== null && v !== undefined) {
            row[k] = new DecimalValue(v);
          } else {
            row[k] = v;
          }
        }
        row.updatedAt = new Date();
        return applyIncludeAndSelect(table, row, { include, select });
      },
      async updateMany({ where, data }) {
        const rows = store[table].filter((r) => matchesWhere(r, where, store));
        for (const row of rows) {
          for (const [k, v] of Object.entries(data)) {
            if (v && typeof v === 'object' && 'increment' in v) {
              row[k] = Number(row[k]) + Number(v.increment);
            } else if (v && typeof v === 'object' && 'decrement' in v) {
              row[k] = Number(row[k]) - Number(v.decrement);
            } else if (decimalFields.includes(k) && v !== null && v !== undefined) {
              row[k] = new DecimalValue(v);
            } else {
              row[k] = v;
            }
          }
          row.updatedAt = new Date();
        }
        return { count: rows.length };
      },
      async upsert({ where, update, create }) {
        const existing = store[table].find((r) => matchesWhere(r, where, store));
        if (existing) {
          return this.update({ where, data: update });
        }
        return this.create({ data: create });
      },
      async delete({ where }) {
        const idx = store[table].findIndex((r) => matchesWhere(r, where, store));
        if (idx === -1) {
          const e = new Error('Record not found');
          e.code = 'P2025';
          throw e;
        }
        const [removed] = store[table].splice(idx, 1);
        return removed;
      },
      async deleteMany({ where }) {
        const before = store[table].length;
        store[table] = store[table].filter((r) => !matchesWhere(r, where, store));
        return { count: before - store[table].length };
      },
      async aggregate({ where, _sum }) {
        const rows = store[table].filter((r) => matchesWhere(r, where, store));
        const sumOut = {};
        for (const field of Object.keys(_sum || {})) {
          let totalPaisa = 0n;
          for (const r of rows) {
            if (r[field] !== null && r[field] !== undefined) {
              totalPaisa += toPaisa(r[field].toString());
            }
          }
          sumOut[field] = rows.length ? new DecimalValue(fromPaisa(totalPaisa)) : null;
        }
        return { _sum: sumOut };
      },
      async groupBy({ by, where, _count, _sum }) {
        const rows = store[table].filter((r) => matchesWhere(r, where, store));
        const keyField = by[0];
        const map = new Map();
        for (const r of rows) {
          const k = r[keyField];
          if (!map.has(k)) map.set(k, []);
          map.get(k).push(r);
        }
        return Array.from(map.entries()).map(([k, list]) => {
          const out = { [keyField]: k };
          if (_count) out._count = { id: list.length };
          if (_sum) {
            out._sum = {};
            for (const f of Object.keys(_sum)) {
              const sumPaisa = list.reduce((acc, r) => acc + toPaisa(r[f]?.toString() || '0'), 0n);
              out._sum[f] = new DecimalValue(fromPaisa(sumPaisa));
            }
          }
          return out;
        });
      },
    };
  }

  const client = {
    user: makeModel('users'),
    shop: makeModel('shops'),
    shopMember: makeModel('shopMembers'),
    shopSequence: makeModel('shopSequences'),
    customer: makeModel('customers'),
    product: makeModel('products', ['price', 'purchasePrice']),
    productVariant: makeModel('productVariants', ['price', 'purchasePrice']),
    order: makeModel('orders', ['subtotal', 'discount', 'deliveryCharge', 'totalAmount', 'advanceAmount', 'dueAmount']),
    orderItem: makeModel('orderItems', ['unitPrice', 'totalPrice', 'unitCost', 'totalCost']),
    orderStatusHistory: makeModel('orderStatusHistory'),
    payment: makeModel('payments', ['amount']),
    expense: makeModel('expenses', ['amount']),
    inventoryMovement: makeModel('inventoryMovements'),
    subscription: makeModel('subscriptions'),
    auditLog: makeModel('auditLogs'),
    async $transaction(fn) {
      return fn(client);
    },
    async $disconnect() {},
  };

  return client;
}
