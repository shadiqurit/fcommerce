/**
 * Extensible Courier Provider Registry for Bangladesh F-commerce.
 * MVP supports manual courier tracking. Future phases can implement
 * real API adapters for Steadfast, Pathao Courier, and RedX once
 * merchant API credentials are configured.
 */

export const COURIER_PROVIDERS = [
  {
    code: 'MANUAL',
    name: 'Manual Tracking',
    supportsApi: false,
    status: 'ACTIVE',
  },
  {
    code: 'STEADFAST',
    name: 'Steadfast Courier',
    supportsApi: false,
    status: 'PLANNED',
    note: 'Manual tracking supported in MVP. API integration requires merchant API key & secret.',
  },
  {
    code: 'PATHAO',
    name: 'Pathao Courier',
    supportsApi: false,
    status: 'PLANNED',
    note: 'Manual tracking supported in MVP. API integration requires Pathao Merchant OAuth credentials.',
  },
  {
    code: 'REDX',
    name: 'RedX Logistics',
    supportsApi: false,
    status: 'PLANNED',
    note: 'Manual tracking supported in MVP. API integration requires RedX API access token.',
  },
  {
    code: 'SUNDARBAN',
    name: 'Sundarban Courier',
    supportsApi: false,
    status: 'MANUAL_ONLY',
  },
  {
    code: 'SA_PARIBAHAN',
    name: 'SA Paribahan',
    supportsApi: false,
    status: 'MANUAL_ONLY',
  },
];

export class BaseCourierAdapter {
  constructor(code) {
    this.code = code;
  }

  async createConsignment() {
    throw new Error(`Automated API booking is not configured for courier provider: ${this.code}`);
  }

  async getTrackingStatus() {
    throw new Error(`Automated API tracking is not configured for courier provider: ${this.code}`);
  }
}
