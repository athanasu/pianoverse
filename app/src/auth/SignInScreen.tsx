import { useId, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { useMessages } from '../i18n/lang'
import { Logo } from '../ui/Brand'
import { Alert, Check, ChevronLeft, GoogleIcon } from '../ui/icons'
import { getAuth } from './client'
import { googleSignIn } from './mode'
import { rememberReturnTo, takeReturnTo, useSession } from './session'
import { AuthError, type AuthErrorCode } from './types'

type FormError = AuthErrorCode | 'invalid_email'

const looksLikeEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)

export function SignInScreen() {
  const m = useMessages()
  const location = useLocation()
  const emailId = useId()
  const status = useSession((s) => s.status)
  const expired = useSession((s) => s.expired)
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState<FormError | null>(null)

  const auth = getAuth()
  const from = (location.state as { from?: string } | null)?.from ?? '/'
  if (!auth) return <Navigate to="/" replace />
  if (status === 'signedIn') return <Navigate to={from} replace />

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    rememberReturnTo(from)
    try {
      await action()
    } catch (e) {
      setError(e instanceof AuthError ? e.code : 'failed')
    } finally {
      setBusy(false)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const address = email.trim()
    if (!looksLikeEmail(address)) {
      setError('invalid_email')
      return
    }
    void run(async () => {
      if ((await auth.signInWithEmail(address)) === 'link_sent') setSentTo(address)
      else takeReturnTo()
    })
  }

  return (
    <div className="screen signin">
      <header className="screen-head">
        <Link to="/" className="icon-btn" aria-label={m.common.home}><ChevronLeft /></Link>
      </header>
      {sentTo ? (
        <div className="signin-card" role="status">
          <span className="finished-mark"><Check /></span>
          <h1 className="proc-title">{m.auth.sentTitle}</h1>
          <p className="signin-text">{m.auth.sentText(sentTo)}</p>
          <button type="button" className="pill-btn" onClick={() => setSentTo(null)}>{m.auth.otherEmail}</button>
        </div>
      ) : (
        <div className="signin-card">
          <Logo />
          <h1 className="proc-title">{m.auth.heading}</h1>
          <p className="signin-text">{m.auth.text}</p>
          {expired && <p className="signin-notice" role="status"><Alert /><span>{m.auth.expired}</span></p>}
          {googleSignIn() && (
            <>
              <button type="button" className="add-btn google" disabled={busy} onClick={() => void run(() => auth.signInWithGoogle())}>
                <GoogleIcon />{m.auth.google}
              </button>
              <p className="signin-or"><span>{m.auth.or}</span></p>
            </>
          )}
          <form className="signin-form" onSubmit={submit} noValidate>
            <label className="field-label" htmlFor={emailId}>{m.auth.email}</label>
            <input
              id={emailId}
              className="text-input"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="you@example.com"
              value={email}
              disabled={busy}
              aria-invalid={error === 'invalid_email'}
              onChange={(e) => {
                setEmail(e.target.value)
                setError(null)
              }}
            />
            {error && <p className="signin-error" role="alert">{m.auth.errors[error]}</p>}
            <button type="submit" className="cta" disabled={busy}>{busy ? m.auth.sending : m.auth.send}</button>
          </form>
          <p className="signin-legal">
            {m.auth.agree} <Link to="/terms">{m.legal.terms}</Link> · <Link to="/privacy">{m.legal.privacy}</Link>
          </p>
        </div>
      )}
    </div>
  )
}
