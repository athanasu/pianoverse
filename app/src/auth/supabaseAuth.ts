import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { AuthError, type AuthClient, type AuthSession } from './types'

export interface SupabaseAuthConfig {
  url: string
  anonKey: string
  /** Where the email link and Google send the user back to. */
  redirectTo: string
}

type CreateClient = (url: string, key: string) => Pick<SupabaseClient, 'auth'>
export type LoadSupabase = () => Promise<{ createClient: CreateClient }>

const toSession = (session: Session | null): AuthSession | null =>
  session ? { email: session.user.email ?? null, token: session.access_token } : null

const toError = (error: { status?: number }) => new AuthError(error.status === 429 ? 'rate_limited' : 'failed')

// The library is imported on first use, so the personal and demo builds never download it.
const loadLibrary: LoadSupabase = () => import('@supabase/supabase-js')

export function createSupabaseAuth(config: SupabaseAuthConfig, load: LoadSupabase = loadLibrary): AuthClient {
  let client: Promise<Pick<SupabaseClient, 'auth'>> | undefined
  const auth = async () => (await (client ??= load().then((lib) => lib.createClient(config.url, config.anonKey)))).auth

  const currentSession = async (): Promise<AuthSession | null> => {
    const { data, error } = await (await auth()).getSession()
    if (error) throw toError(error)
    return toSession(data.session)
  }

  return {
    getSession: currentSession,
    onChange(listener) {
      let stop: (() => void) | undefined
      let stopped = false
      void auth().then((a) => {
        const { data } = a.onAuthStateChange((_event, session) => listener(toSession(session)))
        stop = () => data.subscription.unsubscribe()
        if (stopped) stop()
      })
      return () => {
        stopped = true
        stop?.()
      }
    },
    async signInWithEmail(email) {
      const { error } = await (await auth()).signInWithOtp({ email: email.trim(), options: { emailRedirectTo: config.redirectTo } })
      if (error) throw toError(error)
      return 'link_sent'
    },
    async signInWithGoogle() {
      const { error } = await (await auth()).signInWithOAuth({ provider: 'google', options: { redirectTo: config.redirectTo } })
      if (error) throw toError(error)
    },
    async signOut() {
      await (await auth()).signOut()
    },
    // getSession refreshes an expired access token, so every request gets a valid one.
    getToken: async () => (await currentSession())?.token ?? null,
  }
}
