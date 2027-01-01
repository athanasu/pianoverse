import type { Subscription } from '../api/types'
import { useMessages } from '../i18n/lang'
import { Check } from '../ui/icons'
import type { PricedPlan } from './usePlans'

export type PlanKey = 'pack' | 'monthly' | 'yearly'

export const planKey = (plan: { kind: string; interval: string | null }): PlanKey =>
  plan.kind === 'pack' ? 'pack' : plan.interval === 'year' ? 'yearly' : 'monthly'

const LIVE = ['active', 'trialing', 'past_due', 'paused']

interface Props {
  plans: PricedPlan[]
  /** `showcase` is the public price list: prices only, nothing to buy before signing in. */
  mode: 'buy' | 'showcase'
  subscription?: Subscription | null
  busy?: boolean
  onBuy?: (plan: PricedPlan) => void
}

export function PlanCards({ plans, mode, subscription = null, busy = false, onBuy }: Props) {
  const m = useMessages()
  const hasYearly = plans.some((plan) => planKey(plan) === 'yearly')
  // A second subscription would be billed next to the first, so a subscriber can only buy packs here.
  const subscribed = subscription !== null && LIVE.includes(subscription.status)

  return (
    <div className="plan-cards">
      {plans.map((plan) => {
        const key = planKey(plan)
        const copy = m.plans[key]
        const name = key === 'pack' ? m.plans.pack.name(plan.songs) : m.plans[key].name
        const featured = hasYearly ? key === 'yearly' : key === 'monthly'
        const current = subscribed && subscription?.plan === plan.id
        const blocked = subscribed && plan.kind === 'subscription'
        return (
          <article key={plan.id} className={`plan-card${featured ? ' featured' : ''}`} aria-label={name}>
            {key === 'yearly' && <span className="plan-badge">{m.plans.best}</span>}
            <h3 className="plan-name">{name}</h3>
            <p className="plan-price"><b>{plan.price ?? '—'}</b><span>{copy.per}</span></p>
            <ul className="plan-points">
              {copy.points(plan.songs).map((point) => <li key={point}><Check />{point}</li>)}
            </ul>
            {mode === 'showcase' ? null : blocked ? (
              <span className="plan-current">{current && <Check />}{current ? m.plans.current : m.plans.subscribed}</span>
            ) : (
              <button type="button" className={`add-btn${featured ? ' primary' : ''}`} disabled={busy} onClick={() => onBuy?.(plan)}>{copy.cta}</button>
            )}
          </article>
        )
      })}
    </div>
  )
}
