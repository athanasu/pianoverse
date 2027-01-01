import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getAuth } from './client'
import { DEV_EMAIL_KEY, createDevAuth } from './devAuth'
import { authMode, googleSignIn, productMode } from './mode'
import { expireSession, rememberReturnTo, startSession, takeReturnTo, useSession } from './session'
import { createSupabaseAuth, type LoadSupabase } from './supabaseAuth'
import { AuthError } from './types'

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  useSession.setState({ status: 'loading', session: null, expired: false })
})
afterEach(() => vi.unstubAllEnvs())

describe('mode', () => {
  it('is off unless VITE_AUTH names a provider, and needs the backend to sell', () => {
    expect(authMode({})).toBe('none')
    expect(authMode({ VITE_AUTH: 'magic' })).toBe('none')
    expect(authMode({ VITE_AUTH: ' dev ' })).toBe('dev')
    expect(authMode({ VITE_AUTH: 'supabase' })).toBe('supabase')
    expect(productMode({ VITE_AUTH: 'dev' })).toBe(false)
    expect(productMode({ VITE_AUTH: 'dev', VITE_API_URL: 'http://api.test' })).toBe(true)
    expect(productMode({ VITE_API_URL: 'http://api.test' })).toBe(false)
  })

  it('shows Google only with Supabase and the flag', () => {
    expect(googleSignIn({ VITE_AUTH: 'supabase', VITE_AUTH_GOOGLE: '1' })).toBe(true)
    expect(googleSignIn({ VITE_AUTH: 'supabase' })).toBe(false)
    expect(googleSignIn({ VITE_AUTH: 'dev', VITE_AUTH_GOOGLE: '1' })).toBe(false)
  })

  it('picks the client for the build', () => {
    expect(getAuth()).toBeNull()
    vi.stubEnv('VITE_AUTH', 'dev')
    expect(getAuth()).not.toBeNull()
    expect(getAuth()).toBe(getAuth())
  })
})

describe('dev auth', () => {
  it('signs any email in at once and hands out dev:<email> tokens', async () => {
    const auth = createDevAuth()
    const seen: (string | null)[] = []
    const stop = auth.onChange((session) => seen.push(session?.email ?? null))
    expect(await auth.getSession()).toBeNull()
    expect(await auth.getToken()).toBeNull()

    await expect(auth.signInWithEmail('  Maria@Example.com ')).resolves.toBe('signed_in')
    expect(await auth.getSession()).toEqual({ email: 'maria@example.com', token: 'dev:maria@example.com' })
    expect(await auth.getToken()).toBe('dev:maria@example.com')
    expect(localStorage.getItem(DEV_EMAIL_KEY)).toBe('maria@example.com')

    await auth.signOut()
    expect(await auth.getSession()).toBeNull()
    expect(seen).toEqual(['maria@example.com', null])
    stop()
    await auth.signInWithEmail('x@y.zz')
    expect(seen).toHaveLength(2)
    await expect(auth.signInWithGoogle()).rejects.toMatchObject({ code: 'unsupported' })
  })
})

describe('supabase auth', () => {
  const session = { access_token: 'jwt-1', user: { email: 'maria@example.com' } }

  function stubLibrary(current: typeof session | null = session) {
    const unsubscribe = vi.fn()
    let listener: ((event: string, session: unknown) => void) | undefined
    const auth = {
      getSession: vi.fn(async () => ({ data: { session: current }, error: null })),
      onAuthStateChange: vi.fn((fn: (event: string, session: unknown) => void) => {
        listener = fn
        return { data: { subscription: { unsubscribe } } }
      }),
      signInWithOtp: vi.fn(async (): Promise<{ error: { status?: number } | null }> => ({ error: null })),
      signInWithOAuth: vi.fn(async () => ({ error: null })),
      signOut: vi.fn(async () => ({ error: null })),
    }
    const createClient = vi.fn(() => ({ auth }))
    const load = vi.fn(async () => ({ createClient })) as unknown as LoadSupabase
    return { auth, createClient, load, unsubscribe, emit: (s: unknown) => listener?.('SIGNED_IN', s) }
  }

  const config = { url: 'https://p.supabase.co', anonKey: 'anon', redirectTo: 'https://app.test' }

  it('loads the library on first use, once', async () => {
    const lib = stubLibrary()
    const auth = createSupabaseAuth(config, lib.load)
    expect(lib.load).not.toHaveBeenCalled()
    expect(await auth.getSession()).toEqual({ email: 'maria@example.com', token: 'jwt-1' })
    expect(await auth.getToken()).toBe('jwt-1')
    expect(lib.load).toHaveBeenCalledTimes(1)
    expect(lib.createClient).toHaveBeenCalledWith('https://p.supabase.co', 'anon')
  })

  it('sends a link that comes back to the app, and starts Google the same way', async () => {
    const lib = stubLibrary(null)
    const auth = createSupabaseAuth(config, lib.load)
    await expect(auth.signInWithEmail(' maria@example.com ')).resolves.toBe('link_sent')
    expect(lib.auth.signInWithOtp).toHaveBeenCalledWith({ email: 'maria@example.com', options: { emailRedirectTo: 'https://app.test' } })
    await auth.signInWithGoogle()
    expect(lib.auth.signInWithOAuth).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: 'https://app.test' } })
    await auth.signOut()
    expect(lib.auth.signOut).toHaveBeenCalled()
  })

  it('names a rate limit apart from other failures', async () => {
    const lib = stubLibrary(null)
    const auth = createSupabaseAuth(config, lib.load)
    lib.auth.signInWithOtp.mockResolvedValueOnce({ error: { status: 429 } })
    await expect(auth.signInWithEmail('a@b.cc')).rejects.toMatchObject({ code: 'rate_limited' })
    lib.auth.signInWithOtp.mockResolvedValueOnce({ error: { status: 500 } })
    const error = await auth.signInWithEmail('a@b.cc').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(AuthError)
    expect(error).toMatchObject({ code: 'failed' })
  })

  it('passes session changes on and stops when asked', async () => {
    const lib = stubLibrary(null)
    const auth = createSupabaseAuth(config, lib.load)
    const seen: unknown[] = []
    const stop = auth.onChange((s) => seen.push(s))
    await vi.waitFor(() => expect(lib.auth.onAuthStateChange).toHaveBeenCalled())
    lib.emit(session)
    lib.emit(null)
    expect(seen).toEqual([{ email: 'maria@example.com', token: 'jwt-1' }, null])
    stop()
    expect(lib.unsubscribe).toHaveBeenCalled()
  })
})

describe('session', () => {
  it('follows the provider from loading to signed in and out', async () => {
    const auth = createDevAuth()
    const stop = startSession(auth)
    await vi.waitFor(() => expect(useSession.getState().status).toBe('signedOut'))
    await auth.signInWithEmail('maria@example.com')
    expect(useSession.getState()).toMatchObject({ status: 'signedIn', session: { token: 'dev:maria@example.com' } })
    stop()
    await auth.signOut()
    expect(useSession.getState().status).toBe('signedIn')
  })

  it('marks a rejected token as expired and signs out', async () => {
    const auth = createDevAuth()
    await auth.signInWithEmail('maria@example.com')
    const stop = startSession(auth)
    await vi.waitFor(() => expect(useSession.getState().status).toBe('signedIn'))
    await expireSession(auth)
    expect(useSession.getState()).toMatchObject({ status: 'signedOut', session: null, expired: true })
    expect(await auth.getSession()).toBeNull()
    stop()
  })

  it('remembers one place to return to, inside the app only', () => {
    rememberReturnTo('/new')
    expect(takeReturnTo()).toBe('/new')
    expect(takeReturnTo()).toBeNull()
    rememberReturnTo('//evil.test')
    expect(takeReturnTo()).toBeNull()
    rememberReturnTo('https://evil.test')
    expect(takeReturnTo()).toBeNull()
  })
})
