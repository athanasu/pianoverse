import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useLang } from '../i18n/lang'
import { LegalScreen } from '../legal/LegalScreen'
import { legalDoc, publisher } from '../legal/texts'
import { apiFetch, jsonResponse } from '../test/apiFetch'
import { fakePlans } from '../test/fakeApi'
import { productEnv, resetProduct, signOut } from '../test/product'
import { WelcomeScreen } from './WelcomeScreen'

const demoSong = {
  schemaVersion: 1, id: 'demo', title: 'Demo', durationSec: 8, sourceType: 'instrumental',
  tempo: { bpm: 90, beats: [0, 0.667], downbeats: [0] }, timeSignature: [4, 4], key: { tonic: 'A', mode: 'minor' },
  chords: [{ start: 0, end: 8, symbol: 'Am', root: 'A', quality: 'min' }],
  arrangements: {
    easy: { notes: [{ pitch: 60, start: 0, end: 1, velocity: 80, hand: 'R' }] },
    medium: { notes: [{ pitch: 48, start: 0, end: 1, velocity: 80, hand: 'L' }] },
  },
}

beforeEach(() => {
  resetProduct()
  productEnv()
  signOut()
  useLang.setState({ lang: 'el' })
  vi.stubGlobal('fetch', apiFetch({
    'GET /api/billing/plans': () => jsonResponse({ ...fakePlans, freeSongs: 3 }),
    'GET /songs/demo/song.json': () => jsonResponse(demoSong),
  }))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it('says what the app does and offers the demo without an account', async () => {
  render(<MemoryRouter><WelcomeScreen /></MemoryRouter>)
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Ηχογράφησε ένα τραγούδι. Μάθε να το παίζεις.')
  expect(screen.getByRole('link', { name: 'Δοκίμασε το demo' })).toHaveAttribute('href', '/song/demo')
  expect(screen.getByRole('link', { name: 'Σύνδεση' })).toHaveAttribute('href', '/signin')
  expect(screen.getAllByRole('link', { name: 'Ξεκίνα δωρεάν' })[0]).toHaveAttribute('href', '/signin')
  expect(screen.getByRole('link', { name: /Δεν έχεις παίξει ποτέ πιάνο/ })).toHaveAttribute('href', '/learn')
  expect(screen.getAllByRole('listitem').filter((li) => li.className === 'how-step')).toHaveLength(3)
})

it('plays the demo in the hero at the level the visitor picks', async () => {
  const user = userEvent.setup()
  render(<MemoryRouter><WelcomeScreen /></MemoryRouter>)
  const levels = await screen.findByRole('group', { name: 'Επίπεδο δυσκολίας' })
  expect(within(levels).getByRole('button', { name: 'Μέτριο' })).toHaveAttribute('aria-pressed', 'true')
  expect(within(levels).queryByRole('button', { name: 'Δύσκολο' })).not.toBeInTheDocument()
  await user.click(within(levels).getByRole('button', { name: 'Εύκολο' }))
  expect(within(levels).getByRole('button', { name: 'Εύκολο' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('img', { name: 'Νότες που πέφτουν προς το πληκτρολόγιο' })).toBeInTheDocument()
})

it('shows the prices, the free songs the server gives, and the legal links', async () => {
  render(<MemoryRouter><WelcomeScreen /></MemoryRouter>)
  expect(await screen.findByRole('article', { name: 'Πακέτο 10 τραγουδιών' })).toHaveTextContent('€9')
  expect(screen.getByRole('article', { name: 'Ετήσια συνδρομή' })).toHaveTextContent('€59')
  expect(screen.getByRole('article', { name: 'Για αρχή' })).toHaveTextContent('3 τραγούδια για να δοκιμάσεις')
  expect(screen.getAllByText('3 τραγούδια δωρεάν · χωρίς κάρτα')).toHaveLength(2)
  expect(screen.queryByRole('button', { name: 'Αγόρασε το πακέτο' })).not.toBeInTheDocument()
  for (const [name, href] of [['Όροι χρήσης', '/terms'], ['Απόρρητο', '/privacy'], ['Επιστροφές', '/refunds']]) {
    expect(screen.getByRole('link', { name })).toHaveAttribute('href', href)
  }
  expect(screen.getByRole('link', { name: /Επικοινωνία/ })).toHaveAttribute('href', 'mailto:hello@pianoverse.app')
})

it('still reads well when the server cannot be reached', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
  render(<MemoryRouter><WelcomeScreen /></MemoryRouter>)
  expect(await screen.findAllByText('2 τραγούδια δωρεάν · χωρίς κάρτα')).toHaveLength(2)
  expect(screen.getByRole('article', { name: 'Για αρχή' })).toBeInTheDocument()
  expect(screen.queryByRole('article', { name: 'Πακέτο 10 τραγουδιών' })).not.toBeInTheDocument()
})

it('writes the legal pages in both languages with the publisher from the build', async () => {
  vi.stubEnv('VITE_LEGAL_NAME', 'Acme Music IKE')
  vi.stubEnv('VITE_CONTACT_EMAIL', 'help@acme.test')
  expect(publisher()).toEqual({ name: 'Acme Music IKE', email: 'help@acme.test' })
  const user = userEvent.setup()
  render(<MemoryRouter><LegalScreen page="terms" /></MemoryRouter>)
  expect(screen.getByRole('heading', { level: 1, name: 'Όροι χρήσης' })).toBeInTheDocument()
  expect(screen.getByText(/παρέχει ο\/η Acme Music IKE/)).toBeInTheDocument()
  expect(screen.getByText(/Η Paddle.com είναι ο έμπορος \(Merchant of Record\)/)).toBeInTheDocument()
  expect(screen.getAllByText(/γράψε μας στο help@acme.test/)).not.toHaveLength(0)
  expect(screen.getByRole('link', { name: 'Επιστροφές' })).toHaveAttribute('href', '/refunds')
  await user.click(screen.getByRole('button', { name: 'EN' }))
  expect(screen.getByRole('heading', { level: 1, name: 'Terms of use' })).toBeInTheDocument()
  expect(screen.getByText(/Paddle.com is the Merchant of Record/)).toBeInTheDocument()
})

it('covers the promises each legal page has to make', () => {
  const all = (page: 'terms' | 'privacy' | 'refunds', lang: 'el' | 'en') => {
    const doc = legalDoc(page, lang, { name: 'N', email: 'e@x.test' })
    return [doc.intro, ...doc.sections.flatMap((s) => [s.heading, ...s.paragraphs])].join(' ')
  }
  expect(all('terms', 'en')).toMatch(/right to use/)
  expect(all('terms', 'en')).toMatch(/personal study/)
  expect(all('terms', 'en')).toMatch(/approximate/)
  expect(all('privacy', 'en')).toMatch(/Supabase.*Modal.*Cloudflare.*Paddle/)
  expect(all('privacy', 'el')).toMatch(/Supabase.*Modal.*Cloudflare.*Paddle/)
  expect(all('refunds', 'en')).toMatch(/14 days/)
  expect(all('refunds', 'el')).toMatch(/14 ημέρες/)
  expect(all('refunds', 'en')).toMatch(/fails, the song goes back/)
})
