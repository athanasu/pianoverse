import { vi } from 'vitest'
import { useAccount } from '../account/store'
import { DEV_EMAIL_KEY } from '../auth/devAuth'
import { useSession } from '../auth/session'
import { API_URL } from './apiFetch'

export const EMAIL = 'me@example.com'

/** Switches the app to accounts and payments, the way VITE_AUTH=dev does. */
export function productEnv(): void {
  vi.stubEnv('VITE_API_URL', API_URL)
  vi.stubEnv('VITE_AUTH', 'dev')
}

export function signIn(email = EMAIL): void {
  localStorage.setItem(DEV_EMAIL_KEY, email)
  useSession.setState({ status: 'signedIn', session: { email, token: `dev:${email}` }, expired: false })
}

export function signOut(): void {
  localStorage.removeItem(DEV_EMAIL_KEY)
  useSession.setState({ status: 'signedOut', session: null, expired: false })
}

export function resetProduct(): void {
  localStorage.clear()
  sessionStorage.clear()
  useSession.setState({ status: 'loading', session: null, expired: false })
  useAccount.getState().clear()
}
