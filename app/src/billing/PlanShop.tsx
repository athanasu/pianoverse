import { Link } from 'react-router'
import { useAccount } from '../account/store'
import type { Api } from '../api/client'
import { errorText } from '../api/errorText'
import { useMessages } from '../i18n/lang'
import { PlanCards } from './PlanCards'
import { useCheckout } from './useCheckout'
import { usePlans } from './usePlans'
import type { WaitOptions } from './purchase'

/** The plans with their buy buttons and everything the purchase says while it runs. */
export function PlanShop({ api, wait }: { api: Api; wait?: WaitOptions }) {
  const m = useMessages()
  const catalog = usePlans(api)
  const me = useAccount((s) => s.me)
  const checkout = useCheckout(api, catalog.response, wait)
  const { state } = checkout
  const busy = state.phase === 'opening' || state.phase === 'confirming'

  if (catalog.status === 'loading') return <p className="shop-note" role="status">{m.plans.loading}</p>
  if (catalog.status === 'error') return <p className="shop-note" role="alert">{m.plans.loadFailed}</p>
  if (catalog.plans.length === 0) return <p className="shop-note">{m.plans.none}</p>

  return (
    <div className="shop">
      <PlanCards plans={catalog.plans} mode="buy" subscription={me?.subscription} busy={busy} onBuy={(plan) => void checkout.buy(plan)} />
      <div className="shop-status" role="status">
        {state.phase === 'opening' && <p>{m.plans.opening}</p>}
        {state.phase === 'confirming' && <p className="working">{m.plans.confirming}</p>}
        {state.phase === 'slow' && <p>{m.plans.slow}</p>}
        {state.phase === 'done' && (
          <p className="done">
            <b>{m.plans.done}</b> {me?.credits ? m.plans.songsLeft(me.credits.total) : ''}
          </p>
        )}
        {state.phase === 'error' && <p className="failed">{errorText(m, state.code)}</p>}
      </div>
      <p className="shop-legal">
        {m.plans.paddle} <Link to="/terms">{m.legal.terms}</Link> · <Link to="/refunds">{m.legal.refunds}</Link>
      </p>
    </div>
  )
}
