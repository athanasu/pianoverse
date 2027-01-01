export type AuthMode = 'none' | 'dev' | 'supabase'

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

export function authMode(env: Record<string, unknown> = import.meta.env): AuthMode {
  const value = text(env.VITE_AUTH)
  return value === 'dev' || value === 'supabase' ? value : 'none'
}

/** Accounts and payments are on: sign-in is required to add songs. Needs the backend as well. */
export function productMode(env: Record<string, unknown> = import.meta.env): boolean {
  return authMode(env) !== 'none' && text(env.VITE_API_URL) !== ''
}

export function googleSignIn(env: Record<string, unknown> = import.meta.env): boolean {
  return authMode(env) === 'supabase' && text(env.VITE_AUTH_GOOGLE) === '1'
}
