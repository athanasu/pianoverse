import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Me } from '../api/types'
import { getAuth } from '../auth/client'
import { RequireAccount } from '../auth/RequireAccount'
import { startSession, useSession } from '../auth/session'
import { useLang } from '../i18n/lang'
import { API_URL, apiFetch, jsonResponse } from '../test/apiFetch'
import { fakeMe, fakePlans } from '../test/fakeApi'
import { productEnv, resetProduct, signIn } from '../test/product'
import { AccountScreen } from './AccountScreen'
import { formatDate } from './format'
import { songsLeft, useAccount } from './store'

const subscriber: Me = fakeMe(2, {
  credits: { total: 26, permanent: 2, subscription: { remaining: 24, allowance: 30, resetsAt: '2027-02-01T10:00:00Z' } },
  subscription: { plan: 'monthly', status: 'active', renewsAt: '2027-02-01T10:00:00Z', endsAt: null },
})
const paddlePlans = { ...fakePlans, provider: 'paddle', clientToken: null }

beforeEach(() => {
  resetProduct()
  productEnv()
  signIn()
  useLang.setState({ lang: 'el' })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

let stop: (() => void) | undefined
afterEach(() => stop?.())

function renderAccount(openUrl = vi.fn()) {
  stop = startSession(getAuth()!)
  return render(
    <MemoryRouter initialEntries={['/account']}>
      <Routes>
        <Route path="/account" element={<RequireAccount><AccountScreen openUrl={openUrl} /></RequireAccount>} />
        <Route path="/" element={<p>home page</p>} />
        <Route path="/signin" element={<p>sign-in page</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

it('formats dates in the chosen language', () => {
  expect(formatDate('2027-02-01T10:00:00Z', 'el')).toBe('1 Φεβρουαρίου 2027')
  expect(formatDate('2027-02-01T10:00:00Z', 'en')).toBe('1 February 2027')
  expect(formatDate('soon', 'en')).toBe('soon')
})

it('counts songs left only when the server limits them', () => {
  expect(songsLeft(null)).toBeNull()
  expect(songsLeft(fakeMe(3))).toBe(3)
  expect(songsLeft({ ...fakeMe(), credits: null })).toBeNull()
})

it('shows the songs, where they come from and the subscription', async () => {
  vi.stubGlobal('fetch', apiFetch({ 'GET /api/me': () => jsonResponse(subscriber), 'GET /api/billing/plans': () => jsonResponse(paddlePlans) }))
  renderAccount()
  expect(await screen.findByText('26')).toBeInTheDocument()
  expect(screen.getByText('me@example.com')).toBeInTheDocument()
  expect(screen.getByText('Από τη συνδρομή: 24 από 30')).toBeInTheDocument()
  expect(screen.getByText('ανανεώνονται στις 1 Φεβρουαρίου 2027')).toBeInTheDocument()
  expect(screen.getByText('Δικά σου, χωρίς λήξη: 2')).toBeInTheDocument()
  expect(screen.getByText('Μηνιαία')).toBeInTheDocument()
  expect(screen.getByText('Ανανεώνεται στις 1 Φεβρουαρίου 2027.')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Πάρε περισσότερα' })).toHaveAttribute('href', '/plans')
})

it('says when a subscription will end or needs a new card', async () => {
  let me: Me = { ...subscriber, subscription: { plan: 'yearly', status: 'active', renewsAt: null, endsAt: '2027-03-05T00:00:00Z' } }
  vi.stubGlobal('fetch', apiFetch({ 'GET /api/me': () => jsonResponse(me), 'GET /api/billing/plans': () => jsonResponse(paddlePlans) }))
  const { unmount } = renderAccount()
  expect(await screen.findByText('Λήγει στις 5 Μαρτίου 2027 και δεν θα ανανεωθεί.')).toBeInTheDocument()
  expect(screen.getByText('Ετήσια')).toBeInTheDocument()
  unmount()
  useAccount.getState().clear()
  me = { ...subscriber, subscription: { plan: 'monthly', status: 'past_due', renewsAt: null, endsAt: null } }
  renderAccount()
  expect(await screen.findByText(/Η τελευταία πληρωμή απέτυχε/)).toBeInTheDocument()
})

it("opens Paddle's customer portal, and explains when there is nothing to manage", async () => {
  let customer = false
  vi.stubGlobal('fetch', apiFetch({
    'GET /api/me': () => jsonResponse(fakeMe()),
    'GET /api/billing/plans': () => jsonResponse(paddlePlans),
    'POST /api/billing/portal': () => (customer ? jsonResponse({ url: 'https://portal.test/x' }) : jsonResponse({ error: { code: 'no_customer', message: 'None.' } }, 409)),
  }))
  const openUrl = vi.fn()
  const user = userEvent.setup()
  renderAccount(openUrl)
  expect(await screen.findByText('Δεν έχεις συνδρομή.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /Διαχείριση και αποδείξεις/ }))
  expect(await screen.findByText('Δεν έχεις κάνει ακόμα καμία αγορά.')).toBeInTheDocument()
  customer = true
  await user.click(screen.getByRole('button', { name: /Διαχείριση και αποδείξεις/ }))
  await vi.waitFor(() => expect(openUrl).toHaveBeenCalledWith('https://portal.test/x'))
})

it('cancels a test subscription with the local provider instead of the portal', async () => {
  let me = subscriber
  const fetchMock = apiFetch({
    'GET /api/me': () => jsonResponse(me),
    'GET /api/billing/plans': () => jsonResponse(fakePlans),
    'POST /api/billing/fake/cancel': () => {
      me = { ...subscriber, subscription: { plan: 'monthly', status: 'active', renewsAt: null, endsAt: '2027-02-01T10:00:00Z' } }
      return new Response(null, { status: 204 })
    },
  })
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  renderAccount()
  await user.click(await screen.findByRole('button', { name: 'Ακύρωση συνδρομής (δοκιμή)' }))
  expect(await screen.findByText('Λήγει στις 1 Φεβρουαρίου 2027 και δεν θα ανανεωθεί.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Διαχείριση/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Ακύρωση συνδρομής (δοκιμή)' })).not.toBeInTheDocument()
})

it('signs out and leaves for the home page', async () => {
  vi.stubGlobal('fetch', apiFetch({ 'GET /api/me': () => jsonResponse(fakeMe()), 'GET /api/billing/plans': () => jsonResponse(fakePlans) }))
  const user = userEvent.setup()
  renderAccount()
  await user.click(await screen.findByRole('button', { name: 'Αποσύνδεση' }))
  expect(await screen.findByText('home page')).toBeInTheDocument()
  expect(useSession.getState().status).toBe('signedOut')
  expect(useAccount.getState().me).toBeNull()
})

it('deletes the account only after the word is typed', async () => {
  const fetchMock = apiFetch({
    'GET /api/me': () => jsonResponse(fakeMe()),
    'GET /api/billing/plans': () => jsonResponse(fakePlans),
    'DELETE /api/me': () => new Response(null, { status: 204 }),
  })
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  renderAccount()
  await user.click(await screen.findByRole('button', { name: 'Διαγραφή λογαριασμού' }))
  const dialog = screen.getByRole('alertdialog', { name: 'Διαγραφή λογαριασμού' })
  expect(dialog).toHaveTextContent('Η συνδρομή ακυρώνεται αμέσως.')
  const confirm = screen.getByRole('button', { name: 'Διαγραφή για πάντα' })
  expect(confirm).toBeDisabled()
  await user.type(screen.getByLabelText('Γράψε ΔΙΑΓΡΑΦΗ για να συνεχίσεις'), 'διαγραφή')
  expect(confirm).toBeEnabled()
  await user.click(confirm)
  expect(await screen.findByText('home page')).toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledWith(`${API_URL}/api/me`, expect.objectContaining({ method: 'DELETE' }))
  expect(localStorage.getItem('pianoverse.devEmail')).toBeNull()
})

it('keeps the account when the delete fails, and Escape closes the question', async () => {
  vi.stubGlobal('fetch', apiFetch({
    'GET /api/me': () => jsonResponse(fakeMe()),
    'GET /api/billing/plans': () => jsonResponse(fakePlans),
    'DELETE /api/me': () => jsonResponse({ error: { code: 'internal', message: 'no' } }, 500),
  }))
  const user = userEvent.setup()
  renderAccount()
  await user.click(await screen.findByRole('button', { name: 'Διαγραφή λογαριασμού' }))
  await user.type(screen.getByLabelText('Γράψε ΔΙΑΓΡΑΦΗ για να συνεχίσεις'), 'ΔΙΑΓΡΑΦΗ')
  await user.click(screen.getByRole('button', { name: 'Διαγραφή για πάντα' }))
  expect(await screen.findByText('Η διαγραφή δεν έγινε. Δοκίμασε ξανά.')).toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  expect(screen.getByText('me@example.com')).toBeInTheDocument()
})
