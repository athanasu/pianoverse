export interface AuthSession {
  email: string | null
  token: string
}

/** `link_sent`: the user finishes from their inbox. `signed_in`: the session already exists. */
export type EmailSignIn = 'signed_in' | 'link_sent'

export type AuthErrorCode = 'rate_limited' | 'unsupported' | 'failed'

export class AuthError extends Error {
  readonly code: AuthErrorCode

  constructor(code: AuthErrorCode) {
    super(code)
    this.name = 'AuthError'
    this.code = code
  }
}

export interface AuthClient {
  getSession(): Promise<AuthSession | null>
  onChange(listener: (session: AuthSession | null) => void): () => void
  signInWithEmail(email: string): Promise<EmailSignIn>
  signInWithGoogle(): Promise<void>
  signOut(): Promise<void>
  getToken(): Promise<string | null>
}
