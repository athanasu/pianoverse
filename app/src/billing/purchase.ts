import type { Me, Plan, Subscription } from '../api/types'

const ACTIVE = ['active', 'trialing']
const isActive = (sub: Subscription | null | undefined) => sub != null && ACTIVE.includes(sub.status)

/** True once the account shows what the plan sells: more lasting songs, or a live subscription to it. */
export function purchased(before: Me | null, after: Me, plan: Plan): boolean {
  if (plan.kind === 'pack') return (after.credits?.permanent ?? 0) > (before?.credits?.permanent ?? 0)
  const was = before?.subscription
  const wasThisPlan = isActive(was) && was?.plan === plan.id
  return isActive(after.subscription) && after.subscription?.plan === plan.id && !wasThisPlan
}

export interface WaitOptions {
  intervalMs?: number
  timeoutMs?: number
  sleep?: (ms: number) => Promise<void>
}

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * Paddle tells the server about a payment with a webhook, some time after the checkout closes.
 * Polls the account until the purchase shows; null means it has not arrived in time.
 */
export async function waitForPurchase(getMe: () => Promise<Me>, before: Me | null, plan: Plan, options: WaitOptions = {}): Promise<Me | null> {
  const { intervalMs = 2000, timeoutMs = 60_000, sleep = realSleep } = options
  for (let waited = 0; waited <= timeoutMs; waited += intervalMs) {
    try {
      const me = await getMe()
      if (purchased(before, me, plan)) return me
    } catch {
      // a failed poll is retried like a pending one
    }
    await sleep(intervalMs)
  }
  return null
}
