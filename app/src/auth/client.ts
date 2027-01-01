import { createDevAuth } from './devAuth'
import { authMode, type AuthMode } from './mode'
import { createSupabaseAuth } from './supabaseAuth'
import type { AuthClient } from './types'

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

let cached: { mode: AuthMode; client: AuthClient | null } | undefined

function create(mode: AuthMode, env: Record<string, unknown>): AuthClient | null {
  if (mode === 'dev') return createDevAuth()
  if (mode === 'supabase') {
    return createSupabaseAuth({ url: text(env.VITE_SUPABASE_URL), anonKey: text(env.VITE_SUPABASE_ANON_KEY), redirectTo: window.location.origin })
  }
  return null
}

/** The sign-in provider for this build, or null when the app runs without accounts. */
export function getAuth(env: Record<string, unknown> = import.meta.env): AuthClient | null {
  const mode = authMode(env)
  if (cached?.mode !== mode) cached = { mode, client: create(mode, env) }
  return cached.client
}

export function setAuthForTests(client: AuthClient | null, mode: AuthMode = 'dev'): void {
  cached = { mode, client }
}
