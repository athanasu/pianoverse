import { useEffect, useState } from 'react'
import type { Api } from '../api/client'
import type { Plan, PlansResponse } from '../api/types'
import { loadPaddle, previewPrices } from './paddle'

export interface PricedPlan extends Plan {
  /** null while Paddle has not answered, or when it cannot be reached. */
  price: string | null
}

export interface Catalog {
  status: 'loading' | 'ready' | 'error'
  response: PlansResponse | null
  freeSongs: number | null
  plans: PricedPlan[]
}

const EMPTY: Catalog = { status: 'loading', response: null, freeSongs: null, plans: [] }

export function withPrices(response: PlansResponse, prices: Record<string, string>): PricedPlan[] {
  return response.plans.map((plan) => ({ ...plan, price: plan.displayPrice ?? prices[plan.priceId] ?? null }))
}

/** What is on sale, with prices: from the server for the fake provider, from Paddle otherwise. */
export function usePlans(api: Api | null): Catalog {
  const [catalog, setCatalog] = useState<Catalog>(EMPTY)

  useEffect(() => {
    if (!api) return
    let alive = true
    void (async () => {
      let response: PlansResponse
      try {
        response = await api.getPlans()
      } catch {
        if (alive) setCatalog({ ...EMPTY, status: 'error' })
        return
      }
      if (!alive) return
      setCatalog({ status: 'ready', response, freeSongs: response.freeSongs, plans: withPrices(response, {}) })
      if (response.provider !== 'paddle' || !response.clientToken) return
      try {
        const paddle = await loadPaddle({ environment: response.environment, clientToken: response.clientToken })
        const prices = await previewPrices(paddle, response.plans.map((plan) => plan.priceId))
        if (alive) setCatalog((c) => ({ ...c, plans: withPrices(response, prices) }))
      } catch {
        // without Paddle the plans still show, just without a price
      }
    })()
    return () => {
      alive = false
    }
  }, [api])

  return catalog
}
