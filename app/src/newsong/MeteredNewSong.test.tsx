import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useLang } from '../i18n/lang'
import { apiFetch, jsonResponse } from '../test/apiFetch'
import { fakeMe, fakePlans } from '../test/fakeApi'
import { productEnv, resetProduct, signIn } from '../test/product'
import { takeHandOff } from './handoff'
import { NewSongScreen } from './NewSongScreen'

const SUBMIT = 'Τέλος — βγάλε μου πιάνο'

beforeEach(() => {
  resetProduct()
  productEnv()
  signIn()
  useLang.setState({ lang: 'el' })
  takeHandOff()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const renderNew = () =>
  render(
    <MemoryRouter initialEntries={['/new']}>
      <Routes>
        <Route path="/new" element={<NewSongScreen />} />
        <Route path="/processing/:jobId" element={<p>processing page</p>} />
      </Routes>
    </MemoryRouter>,
  )

it('says that sending uses one song and how many are left', async () => {
  vi.stubGlobal('fetch', apiFetch({ 'GET /api/me': () => jsonResponse(fakeMe(2)) }))
  renderNew()
  expect(await screen.findByText('Θα χρησιμοποιηθεί 1 τραγούδι · μένουν 2')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Νέο τραγούδι' })).toBeInTheDocument()
})

it('shows the plans instead of the recorder at zero, and the recorder again after a purchase', async () => {
  let permanent = 0
  vi.stubGlobal('fetch', apiFetch({
    'GET /api/me': () => jsonResponse(fakeMe(permanent)),
    'GET /api/billing/plans': () => jsonResponse(fakePlans),
    'POST /api/billing/fake/checkout': () => {
      permanent = 10
      return new Response(null, { status: 204 })
    },
  }))
  const user = userEvent.setup()
  renderNew()
  expect(await screen.findByRole('heading', { name: 'Τελείωσαν τα τραγούδια σου' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: SUBMIT })).not.toBeInTheDocument()
  await user.click(await screen.findByRole('button', { name: 'Αγόρασε το πακέτο' }))
  expect(await screen.findByText('Θα χρησιμοποιηθεί 1 τραγούδι · μένουν 10')).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Τελείωσαν τα τραγούδια σου' })).not.toBeInTheDocument()
})

it('turns a refused upload into the plans and keeps the chosen file behind them', async () => {
  let permanent = 1
  let refuse = true
  vi.stubGlobal('fetch', apiFetch({
    'GET /api/me': () => jsonResponse(fakeMe(permanent)),
    'GET /api/billing/plans': () => jsonResponse(fakePlans),
    'POST /api/jobs': () => {
      if (!refuse) return jsonResponse({ jobId: 'j9' }, 202)
      permanent = 0
      return jsonResponse({ error: { code: 'no_credits', message: 'No songs left.' } }, 402)
    },
    'POST /api/billing/fake/checkout': () => {
      permanent = 10
      refuse = false
      return new Response(null, { status: 204 })
    },
  }))
  const user = userEvent.setup()
  renderNew()
  await screen.findByText('Θα χρησιμοποιηθεί 1 τραγούδι · μένουν 1')
  await user.click(screen.getByRole('button', { name: 'Από αρχείο' }))
  await user.upload(screen.getByLabelText(/Διάλεξε αρχείο ήχου/), new File(['RIFF'], 'Take Five.mp3', { type: 'audio/mpeg' }))
  await vi.waitFor(() => expect(screen.getByRole('button', { name: SUBMIT })).toBeEnabled())
  await user.click(screen.getByRole('button', { name: SUBMIT }))

  expect(await screen.findByRole('heading', { name: 'Τελείωσαν τα τραγούδια σου' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: SUBMIT })).not.toBeInTheDocument()
  await user.click(await screen.findByRole('button', { name: 'Αγόρασε το πακέτο' }))

  expect(await screen.findByText('Θα χρησιμοποιηθεί 1 τραγούδι · μένουν 10')).toBeInTheDocument()
  expect(screen.getByText('Take Five.mp3')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: SUBMIT }))
  expect(await screen.findByText('processing page')).toBeInTheDocument()
})
