import { useEffect, useMemo } from 'react'
import { Link, Navigate } from 'react-router'
import { songsLeft, useAccount } from '../account/store'
import { getApi } from '../api/client'
import { useMessages } from '../i18n/lang'
import { ChevronLeft } from '../ui/icons'
import { PlanShop } from './PlanShop'

export function PlansScreen() {
  const m = useMessages()
  const api = useMemo(() => getApi(), [])
  const me = useAccount((s) => s.me)
  const left = songsLeft(me)

  useEffect(() => {
    if (api) void useAccount.getState().load(api)
  }, [api])

  if (!api) return <Navigate to="/" replace />
  return (
    <div className="library plans-screen">
      <header className="learn-head">
        <Link to="/" className="icon-btn" aria-label={m.common.back}><ChevronLeft /></Link>
        <h1 className="learn-title">{m.plans.title}</h1>
      </header>
      <p className="plans-intro">{m.plans.intro}</p>
      {left !== null && (
        <p className="plans-balance">
          <span>{m.plans.songsLeft(left)}</span>
          {left > 0 && <Link to="/new" className="text-link">{m.plans.addSong}</Link>}
        </p>
      )}
      <PlanShop api={api} />
    </div>
  )
}
