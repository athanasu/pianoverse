import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useLang } from '../i18n/lang'
import { API_URL, apiFetch, jsonResponse } from '../test/apiFetch'
import { fakeMe } from '../test/fakeApi'
import { productEnv, resetProduct, signIn } from '../test/product'
import { LibraryScreen } from './LibraryScreen'

const song = { id: 's1', title: 'Στο Πήλιο', key: { tonic: 'A', mode: 'minor' }, bpm: 94, durationSec: 201, sourceType: 'vocal', chords: ['Am', 'F'] }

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

const server = (songs: unknown[], permanent: number, extra: Parameters<typeof apiFetch>[0] = {}) =>
  apiFetch({
    'GET /api/songs': () => jsonResponse(songs),
    'GET /api/jobs?active=1': () => jsonResponse([]),
    'GET /api/me': () => jsonResponse(fakeMe(permanent)),
    ...extra,
  })

it('shows the songs left and the way to the account, with the user token on every request', async () => {
  const fetchMock = server([song], 2)
  vi.stubGlobal('fetch', fetchMock)
  render(<MemoryRouter><LibraryScreen /></MemoryRouter>)
  const pill = await screen.findByRole('link', { name: 'Σου μένουν 2 τραγούδια' })
  expect(pill).toHaveAttribute('href', '/plans')
  expect(pill).toHaveTextContent('2 τραγούδια')
  expect(screen.getByRole('link', { name: 'Λογαριασμός' })).toHaveAttribute('href', '/account')
  expect(screen.queryByRole('group', { name: 'Γλώσσα' })).not.toBeInTheDocument()
  expect(await screen.findByRole('link', { name: /Στο Πήλιο/ })).toHaveAttribute('href', '/song/s1')
  for (const [, init] of fetchMock.mock.calls) expect(init?.headers).toEqual({ Authorization: 'Bearer dev:me@example.com' })
})

it('marks an empty balance and points a new user to the demo', async () => {
  vi.stubGlobal('fetch', server([], 0))
  render(<MemoryRouter><LibraryScreen /></MemoryRouter>)
  expect(await screen.findByRole('link', { name: 'Σου μένουν 0 τραγούδια' })).toHaveClass('empty')
  expect(await screen.findByRole('link', { name: /άνοιξε το demo/ })).toHaveAttribute('href', '/song/demo')
})

it('deletes a song after asking, and keeps it when the server refuses', async () => {
  let refuse = true
  const fetchMock = server([song], 2, {
    'DELETE /api/songs/s1': () => (refuse ? jsonResponse({ error: { code: 'internal', message: 'no' } }, 500) : new Response(null, { status: 204 })),
  })
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  render(<MemoryRouter><LibraryScreen /></MemoryRouter>)

  await user.click(await screen.findByRole('button', { name: 'Διαγραφή: Στο Πήλιο' }))
  expect(screen.getByRole('alertdialog', { name: 'Να διαγραφεί το τραγούδι;' })).toHaveTextContent('Το «Στο Πήλιο» και η ηχογράφησή του θα σβηστούν οριστικά.')
  await user.click(screen.getByRole('button', { name: 'Άκυρο' }))
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  expect(fetchMock).not.toHaveBeenCalledWith(`${API_URL}/api/songs/s1`, expect.anything())

  await user.click(screen.getByRole('button', { name: 'Διαγραφή: Στο Πήλιο' }))
  await user.click(screen.getByRole('button', { name: 'Διαγραφή' }))
  expect(await screen.findByText('Η διαγραφή δεν έγινε. Δοκίμασε ξανά.')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Στο Πήλιο/ })).toBeInTheDocument()

  refuse = false
  await user.click(screen.getByRole('button', { name: 'Διαγραφή' }))
  await vi.waitFor(() => expect(screen.queryByRole('link', { name: /Στο Πήλιο/ })).not.toBeInTheDocument())
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
})
