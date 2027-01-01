import { AuthError, type AuthClient, type AuthSession } from './types'

export const DEV_EMAIL_KEY = 'pianoverse.devEmail'

/** Local stand-in for real sign-in: any email is accepted at once. The server takes `dev:<email>` only on 127.0.0.1. */
export function createDevAuth(storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = localStorage): AuthClient {
  const listeners = new Set<(session: AuthSession | null) => void>()
  const read = (): AuthSession | null => {
    const email = storage.getItem(DEV_EMAIL_KEY)
    return email ? { email, token: `dev:${email}` } : null
  }
  const emit = () => listeners.forEach((listener) => listener(read()))

  return {
    getSession: async () => read(),
    onChange(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    async signInWithEmail(email) {
      storage.setItem(DEV_EMAIL_KEY, email.trim().toLowerCase())
      emit()
      return 'signed_in'
    },
    async signInWithGoogle() {
      throw new AuthError('unsupported')
    },
    async signOut() {
      storage.removeItem(DEV_EMAIL_KEY)
      emit()
    },
    getToken: async () => read()?.token ?? null,
  }
}
