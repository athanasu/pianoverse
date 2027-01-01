import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { App } from './App'
import { rememberReturnTo, useSession } from './auth/session'
import { useLang } from './i18n/lang'
import { loadIndex, loadSong } from './song/loader'
import { apiFetch, jsonResponse } from './test/apiFetch'
import { fakeMe, fakePlans } from './test/fakeApi'
import { EMAIL, productEnv, resetProduct } from './test/product'

const song = { id: 's1', title: 'Στο Πήλιο', key: { tonic: 'A', mode: 'minor' }, bpm: 94, durationSec: 201, sourceType: 'vocal', chords: ['Am', 'F'] }
const demoIndex = [{ ...song, id: 'demo', title: 'Demo · Am F C G' }]
const unauthorized = () => jsonResponse({ error: { code: 'unauthorized', message: 'Sign in.' } }, 401)

function server(overrides: Parameters<typeof apiFetch>[0] = {}) {
  return apiFetch({
    'GET /api/billing/plans': () => jsonResponse(fakePlans),
    'GET /api/me': () => jsonResponse(fakeMe()),
    'GET /api/songs': () => jsonResponse([song]),
    'GET /api/jobs?active=1': () => jsonResponse([]),
    'GET /songs/index.json': () => jsonResponse(demoIndex),
    'GET /songs/demo/song.json': () => jsonResponse({ nope: true }),
    ...overrides,
  })
}

const open = (path: string) => {
  window.history.pushState({}, '', path)
  return render(<App />)
}

beforeEach(() => {
  resetProduct()
  productEnv()
  useLang.setState({ lang: 'el' })
  vi.stubGlobal('fetch', server())
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it('welcomes a visitor and keeps the screens that need an account behind sign-in', async () => {
  open('/')
  expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Ηχογράφησε ένα τραγούδι.')
  for (const path of ['/new', '/plans', '/account', '/processing/j1', '/song/s1']) {
    const { unmount } = open(path)
    expect(await screen.findByRole('heading', { name: 'Καλώς ήρθες' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/signin')
    unmount()
  }
})

it('leaves the lessons, the demo and the legal pages open to everyone', async () => {
  const lessons = open('/learn')
  expect(await screen.findByRole('heading', { name: 'Μάθε πιάνο' })).toBeInTheDocument()
  lessons.unmount()
  const terms = open('/terms')
  expect(await screen.findByRole('heading', { level: 1, name: 'Όροι χρήσης' })).toBeInTheDocument()
  terms.unmount()
  open('/song/demo')
  await vi.waitFor(() => expect(window.location.pathname).toBe('/song/demo'))
  expect(await screen.findByText('Το κομμάτι είναι από νεότερη έκδοση. Ενημέρωσε την εφαρμογή.')).toBeInTheDocument()
})

it('signs in from a protected page, lands there, and shows the library at home', async () => {
  const user = userEvent.setup()
  open('/account')
  await user.type(await screen.findByLabelText('Email'), EMAIL)
  await user.click(screen.getByRole('button', { name: 'Συνέχεια με email' }))
  expect(await screen.findByRole('heading', { name: 'Λογαριασμός' })).toBeInTheDocument()
  expect(window.location.pathname).toBe('/account')
  await user.click(screen.getByRole('link', { name: 'Πίσω στη βιβλιοθήκη' }))
  expect(await screen.findByRole('link', { name: /Στο Πήλιο/ })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Σου μένουν 2 τραγούδια' })).toBeInTheDocument()
})

it('comes back from a sign-in that left the page to where it started', async () => {
  localStorage.setItem('pianoverse.devEmail', EMAIL)
  rememberReturnTo('/plans')
  open('/')
  expect(await screen.findByRole('heading', { name: 'Περισσότερα τραγούδια' })).toBeInTheDocument()
  expect(window.location.pathname).toBe('/plans')
})

it('sends a user whose session the server no longer accepts back to sign in, with the reason', async () => {
  localStorage.setItem('pianoverse.devEmail', EMAIL)
  vi.stubGlobal('fetch', server({ 'GET /api/me': unauthorized, 'GET /api/songs': unauthorized, 'GET /api/jobs?active=1': unauthorized }))
  open('/account')
  expect(await screen.findByText('Η σύνδεσή σου έληξε. Συνδέσου ξανά.')).toBeInTheDocument()
  expect(window.location.pathname).toBe('/signin')
  expect(useSession.getState().status).toBe('signedOut')
  expect(localStorage.getItem('pianoverse.devEmail')).toBeNull()
})

it('loads songs from the server only for a signed-in user, and the demo always from the app', async () => {
  const fetchMock = server()
  vi.stubGlobal('fetch', fetchMock)
  useSession.setState({ status: 'signedOut', session: null })
  await expect(loadIndex()).resolves.toEqual(demoIndex)
  useSession.setState({ status: 'signedIn', session: { email: EMAIL, token: `dev:${EMAIL}` } })
  localStorage.setItem('pianoverse.devEmail', EMAIL)
  await expect(loadIndex()).resolves.toEqual([song])
  await expect(loadSong('demo')).rejects.toMatchObject({ code: 'schema_mismatch' })
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/songs/index.json', 'http://api.test/api/songs', '/songs/demo/song.json'])
})
