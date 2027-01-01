import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useLang } from '../i18n/lang'
import { productEnv, resetProduct } from '../test/product'
import { getAuth, setAuthForTests } from './client'
import { startSession, useSession } from './session'
import { SignInScreen } from './SignInScreen'
import { AuthError, type AuthClient } from './types'

let stop: (() => void) | undefined

beforeEach(() => {
  resetProduct()
  productEnv()
  useLang.setState({ lang: 'el' })
})
afterEach(() => {
  stop?.()
  stop = undefined
  setAuthForTests(null, 'none')
  vi.unstubAllEnvs()
})

function renderSignIn(from?: string) {
  const auth = getAuth()
  if (auth) stop = startSession(auth)
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/signin', state: from ? { from } : null }]}>
      <Routes>
        <Route path="/signin" element={<SignInScreen />} />
        <Route path="/" element={<p>library page</p>} />
        <Route path="/new" element={<p>new song page</p>} />
        <Route path="/terms" element={<p>terms page</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

const linkAuth = (overrides: Partial<AuthClient> = {}): AuthClient => ({
  getSession: async () => null,
  onChange: () => () => {},
  signInWithEmail: vi.fn(async () => 'link_sent' as const),
  signInWithGoogle: vi.fn(async () => {}),
  signOut: async () => {},
  getToken: async () => null,
  ...overrides,
})

it('signs in with an email and goes back to where sign-in was asked for', async () => {
  const user = userEvent.setup()
  renderSignIn('/new')
  expect(screen.getByRole('heading', { name: 'Καλώς ήρθες' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Συνέχεια με Google' })).not.toBeInTheDocument()
  await user.type(screen.getByLabelText('Email'), 'maria@example.com')
  await user.click(screen.getByRole('button', { name: 'Συνέχεια με email' }))
  expect(await screen.findByText('new song page')).toBeInTheDocument()
  expect(useSession.getState().session?.token).toBe('dev:maria@example.com')
})

it('asks for a real email before doing anything', async () => {
  const user = userEvent.setup()
  renderSignIn()
  await user.type(screen.getByLabelText('Email'), 'maria@')
  await user.click(screen.getByRole('button', { name: 'Συνέχεια με email' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Γράψε ένα σωστό email.')
  expect(useSession.getState().status).toBe('signedOut')
})

it('tells the user to check their inbox when a link was sent', async () => {
  const auth = linkAuth()
  setAuthForTests(auth, 'dev')
  const user = userEvent.setup()
  renderSignIn()
  await user.type(screen.getByLabelText('Email'), 'maria@example.com{Enter}')
  expect(await screen.findByRole('heading', { name: 'Έλεγξε το email σου' })).toBeInTheDocument()
  expect(screen.getByText(/Έστειλα έναν σύνδεσμο στο maria@example.com/)).toBeInTheDocument()
  expect(auth.signInWithEmail).toHaveBeenCalledWith('maria@example.com')
  await user.click(screen.getByRole('button', { name: 'Άλλο email' }))
  expect(screen.getByLabelText('Email')).toBeInTheDocument()
})

it('offers Google when it is switched on, and explains failures', async () => {
  vi.stubEnv('VITE_AUTH', 'supabase')
  vi.stubEnv('VITE_AUTH_GOOGLE', '1')
  const auth = linkAuth({ signInWithEmail: vi.fn(async () => { throw new AuthError('rate_limited') }) })
  setAuthForTests(auth, 'supabase')
  const user = userEvent.setup()
  renderSignIn()
  await user.click(screen.getByRole('button', { name: 'Συνέχεια με Google' }))
  expect(auth.signInWithGoogle).toHaveBeenCalled()
  await user.type(screen.getByLabelText('Email'), 'maria@example.com{Enter}')
  expect(await screen.findByRole('alert')).toHaveTextContent('Πολλές προσπάθειες.')
})

it('explains why an expired session is back here, and links the terms', async () => {
  renderSignIn()
  await vi.waitFor(() => expect(useSession.getState().status).toBe('signedOut'))
  useSession.setState({ expired: true })
  expect(await screen.findByText('Η σύνδεσή σου έληξε. Συνδέσου ξανά.')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Όροι χρήσης' })).toHaveAttribute('href', '/terms')
})
