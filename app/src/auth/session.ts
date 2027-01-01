import { create } from 'zustand'
import type { AuthClient, AuthSession } from './types'

interface SessionState {
  status: 'loading' | 'signedOut' | 'signedIn'
  session: AuthSession | null
  /** The server rejected the token: the sign-in screen explains why the user is back there. */
  expired: boolean
}

export const useSession = create<SessionState>(() => ({ status: 'loading', session: null, expired: false }))

export const signedIn = () => useSession.getState().status === 'signedIn'

/** Keeps the store in step with the provider. Returns the function that stops it. */
export function startSession(auth: AuthClient): () => void {
  let alive = true
  const apply = (session: AuthSession | null) => {
    if (!alive) return
    useSession.setState((s) => ({ status: session ? 'signedIn' : 'signedOut', session, expired: session ? false : s.expired }))
  }
  const stop = auth.onChange(apply)
  auth.getSession().then(apply, () => apply(null))
  return () => {
    alive = false
    stop()
  }
}

export async function expireSession(auth: AuthClient): Promise<void> {
  if (!signedIn()) return
  useSession.setState({ status: 'signedOut', session: null, expired: true })
  await auth.signOut().catch(() => undefined)
}

const RETURN_TO_KEY = 'pianoverse.returnTo'

/** Remembers where sign-in started, across the trip to the inbox or to Google and back. */
export function rememberReturnTo(path: string): void {
  try {
    sessionStorage.setItem(RETURN_TO_KEY, path)
  } catch {
    // storage blocked: the user lands on the library instead
  }
}

export function takeReturnTo(): string | null {
  try {
    const path = sessionStorage.getItem(RETURN_TO_KEY)
    sessionStorage.removeItem(RETURN_TO_KEY)
    return path && path.startsWith('/') && !path.startsWith('//') ? path : null
  } catch {
    return null
  }
}
