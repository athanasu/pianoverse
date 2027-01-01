import { Link } from 'react-router'
import type { Api } from '../api/client'
import { useMessages } from '../i18n/lang'
import { Close } from '../ui/icons'
import { PlanShop } from './PlanShop'

/** Stands in for the New song screen while the user has no songs left. */
export function Paywall({ api }: { api: Api }) {
  const m = useMessages()
  return (
    <div className="library paywall">
      <header className="screen-head">
        <Link to="/" className="icon-btn" aria-label={m.common.close}><Close /></Link>
        <span className="screen-title">{m.newSong.title}</span>
      </header>
      <div className="paywall-intro">
        <span className="paywall-mark" aria-hidden="true"><i /><i /><i /></span>
        <h1 className="proc-title">{m.plans.paywallTitle}</h1>
        <p>{m.plans.paywallText}</p>
      </div>
      <PlanShop api={api} />
    </div>
  )
}
