import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router'
import { ApiError, getApi } from '../api/client'
import type { Subscription } from '../api/types'
import { getAuth } from '../auth/client'
import { useSession } from '../auth/session'
import { usePlans } from '../billing/usePlans'
import { useLang, useMessages } from '../i18n/lang'
import type { Messages } from '../i18n/messages'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { ChevronLeft, ChevronRight } from '../ui/icons'
import { LangSwitch } from '../ui/LangSwitch'
import { formatDate } from './format'
import { useAccount } from './store'

// Greek capitals are typed with or without the accent; both must match.
const plain = (value: string) => value.trim().toUpperCase().normalize('NFD').replace(/\p{M}/gu, '')

function subscriptionLine(m: Messages, sub: Subscription, date: (iso: string) => string): string {
  if (sub.endsAt && sub.status !== 'canceled') return m.account.ends(date(sub.endsAt))
  if (sub.renewsAt && (sub.status === 'active' || sub.status === 'trialing')) return m.account.renews(date(sub.renewsAt))
  return m.account.status[sub.status]
}

const leaveTo = (url: string) => window.location.assign(url)

export function AccountScreen({ openUrl = leaveTo }: { openUrl?: (url: string) => void }) {
  const m = useMessages()
  const lang = useLang((s) => s.lang)
  const api = useMemo(() => getApi(), [])
  const auth = getAuth()
  const me = useAccount((s) => s.me)
  const failed = useAccount((s) => s.failed)
  const sessionEmail = useSession((s) => s.session?.email)
  const catalog = usePlans(api)
  const [portal, setPortal] = useState<'idle' | 'opening' | 'no_customer' | 'failed'>('idle')
  const [deleting, setDeleting] = useState<'closed' | 'open' | 'busy' | 'failed'>('closed')
  const [typed, setTyped] = useState('')

  useEffect(() => {
    if (api) void useAccount.getState().load(api)
  }, [api])

  if (!api || !auth) return <Navigate to="/" replace />

  const email = me?.user.email ?? sessionEmail ?? ''
  const date = (iso: string) => formatDate(iso, lang)
  const credits = me?.credits
  const sub = me?.subscription ?? null
  const planNames: Partial<Record<string, string>> = m.account.planNames
  const fake = catalog.response?.provider === 'fake'

  const openPortal = async () => {
    setPortal('opening')
    try {
      openUrl(await api.openPortal())
    } catch (e) {
      setPortal(e instanceof ApiError && e.code === 'no_customer' ? 'no_customer' : 'failed')
    }
  }
  const cancelFake = async () => {
    await api.fakeCancel().catch(() => undefined)
    await useAccount.getState().load(api)
  }
  const signOut = async () => {
    await auth.signOut()
    useAccount.getState().clear()
  }
  const deleteAccount = async () => {
    setDeleting('busy')
    try {
      await api.deleteAccount()
      await signOut()
    } catch {
      setDeleting('failed')
    }
  }
  const closeDelete = () => {
    setDeleting('closed')
    setTyped('')
  }

  return (
    <div className="library account">
      <header className="learn-head">
        <Link to="/" className="icon-btn" aria-label={m.common.back}><ChevronLeft /></Link>
        <h1 className="learn-title">{m.account.title}</h1>
      </header>

      <section className="account-id">
        <span className="avatar" aria-hidden="true">{(email[0] ?? '?').toUpperCase()}</span>
        <span className="account-email">{email}</span>
      </section>

      {failed && !me && <p className="shop-note" role="alert">{m.account.loadFailed}</p>}

      {credits && (
        <section className="account-card songs-card">
          <h2 className="field-label">{m.account.available}</h2>
          <p className="songs-total"><b>{credits.total}</b></p>
          <ul className="songs-breakdown">
            {credits.subscription && (
              <li>
                <span>{m.account.fromSubscription(credits.subscription.remaining, credits.subscription.allowance)}</span>
                <small>{m.account.resets(date(credits.subscription.resetsAt))}</small>
              </li>
            )}
            <li><span>{m.account.permanent(credits.permanent)}</span></li>
          </ul>
          <Link to="/plans" className="add-btn primary">{m.account.getMore}</Link>
        </section>
      )}

      {me && (
        <section className="account-card">
          <h2 className="field-label">{m.account.subscription}</h2>
          {sub ? (
            <>
              <p className="sub-plan">{planNames[sub.plan] ?? sub.plan}</p>
              <p className={`sub-line${sub.status === 'past_due' ? ' warn' : ''}`}>{subscriptionLine(m, sub, date)}</p>
            </>
          ) : (
            <p className="sub-line">{m.account.noSubscription}</p>
          )}
          {fake ? (
            sub && sub.status !== 'canceled' && !sub.endsAt && <button type="button" className="row-btn" onClick={() => void cancelFake()}>{m.account.fakeCancel}</button>
          ) : (
            <>
              <button type="button" className="row-btn" disabled={portal === 'opening'} onClick={() => void openPortal()}>
                <span><b>{m.account.manage}</b><small>{m.account.manageHint}</small></span>
                <ChevronRight />
              </button>
              {portal === 'no_customer' && <p className="sub-line" role="status">{m.account.noCustomer}</p>}
              {portal === 'failed' && <p className="sub-line warn" role="alert">{m.account.portalFailed}</p>}
            </>
          )}
        </section>
      )}

      <section className="account-card account-row">
        <h2 className="field-label">{m.library.language}</h2>
        <LangSwitch />
      </section>

      <nav className="account-links">
        <Link to="/terms">{m.legal.terms}</Link>
        <Link to="/privacy">{m.legal.privacy}</Link>
        <Link to="/refunds">{m.legal.refunds}</Link>
      </nav>

      <div className="account-actions">
        <button type="button" className="pill-btn" onClick={() => void signOut()}>{m.account.signOut}</button>
        <button type="button" className="pill-btn quiet-danger" onClick={() => setDeleting('open')}>{m.account.deleteTitle}</button>
      </div>

      {deleting !== 'closed' && (
        <ConfirmDialog
          title={m.account.deleteTitle}
          text={m.account.deleteText}
          confirmLabel={m.account.deleteCta}
          busy={deleting === 'busy'}
          confirmDisabled={plain(typed) !== plain(m.account.deleteWord)}
          error={deleting === 'failed' ? m.account.deleteFailed : null}
          onConfirm={() => void deleteAccount()}
          onCancel={closeDelete}
        >
          <label className="dialog-field">
            <span>{m.account.deleteConfirm(m.account.deleteWord)}</span>
            <input className="text-input" type="text" autoComplete="off" autoCapitalize="characters" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </label>
        </ConfirmDialog>
      )}
    </div>
  )
}
