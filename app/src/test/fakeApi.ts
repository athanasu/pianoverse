import { vi } from 'vitest'
import type { Api } from '../api/client'
import type { Job, Me, PlansResponse } from '../api/types'

export const fakePlans: PlansResponse = {
  provider: 'fake',
  environment: null,
  clientToken: null,
  freeSongs: 2,
  plans: [
    { id: 'pack', kind: 'pack', songs: 10, interval: null, priceId: 'pri_pack', displayPrice: '€9' },
    { id: 'monthly', kind: 'subscription', songs: 30, interval: 'month', priceId: 'pri_monthly', displayPrice: '€7' },
    { id: 'yearly', kind: 'subscription', songs: 30, interval: 'year', priceId: 'pri_yearly', displayPrice: '€59' },
  ],
}

export function fakeMe(permanent = 2, overrides: Partial<Me> = {}): Me {
  return {
    user: { id: 'u1', email: 'me@example.com' },
    accounts: true,
    credits: { total: permanent, permanent, subscription: null },
    subscription: null,
    ...overrides,
  }
}

export function fakeApi(overrides: Partial<Api> = {}): Api {
  return {
    listSongs: vi.fn(async () => []),
    getSong: vi.fn(async () => ({})),
    listJobs: vi.fn(async () => []),
    getJob: vi.fn(async (): Promise<Job> => {
      throw new Error('getJob not stubbed')
    }),
    createJob: vi.fn(async () => 'j1'),
    dismissJob: vi.fn(async () => {}),
    deleteSong: vi.fn(async () => {}),
    getMe: vi.fn(async () => fakeMe()),
    deleteAccount: vi.fn(async () => {}),
    getPlans: vi.fn(async () => fakePlans),
    openPortal: vi.fn(async () => 'https://portal.test'),
    fakeCheckout: vi.fn(async () => {}),
    fakeCancel: vi.fn(async () => {}),
    ...overrides,
  }
}
