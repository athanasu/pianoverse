import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAccount } from '../account/store'
import { ApiError } from '../api/client'
import type { PlansResponse } from '../api/types'
import { useLang } from '../i18n/lang'
import { fakeApi, fakeMe, fakePlans } from '../test/fakeApi'
import { resetProduct } from '../test/product'
import { resetPaddleForTests, type Paddle, type PaddleEvent } from './paddle'
import { PlanShop } from './PlanShop'

const instant = { sleep: async () => {} }
const paddlePlans: PlansResponse = {
  ...fakePlans,
  provider: 'paddle',
  environment: 'sandbox',
  clientToken: 'test_123',
  plans: fakePlans.plans.map(({ displayPrice: _displayPrice, ...plan }) => plan),
}

function servePaddle() {
  let callback: ((event: PaddleEvent) => void) | undefined
  const paddle: Paddle = {
    Environment: { set: vi.fn() },
    Initialize: vi.fn((options) => {
      callback = options.eventCallback
    }),
    Checkout: { open: vi.fn(), close: vi.fn() },
    PricePreview: vi.fn(async () => ({
      data: { details: { lineItems: [{ price: { id: 'pri_pack' }, formattedTotals: { total: '€9.00' } }, { price: { id: 'pri_monthly' }, formattedTotals: { total: '€7.00' } }] } },
    })),
  }
  vi.spyOn(document.head, 'appendChild').mockImplementation((node) => {
    ;(window as unknown as { Paddle?: Paddle }).Paddle = paddle
    queueMicrotask(() => (node as HTMLScriptElement).onload?.call(node as HTMLScriptElement, new Event('load')))
    return node
  })
  return { paddle, fire: (name: string) => callback?.({ name }) }
}

beforeEach(() => {
  resetProduct()
  resetPaddleForTests()
  useLang.setState({ lang: 'el' })
})
afterEach(() => {
  vi.restoreAllMocks()
  delete (window as unknown as { Paddle?: Paddle }).Paddle
})

const renderShop = (api = fakeApi()) => render(<MemoryRouter><PlanShop api={api} wait={instant} /></MemoryRouter>)

it('lists the plans with the prices the local provider gives', async () => {
  renderShop()
  expect(screen.getByRole('status')).toHaveTextContent('Φορτώνω τα πλάνα…')
  expect(await screen.findByRole('article', { name: 'Πακέτο 10 τραγουδιών' })).toHaveTextContent('€9')
  expect(screen.getByRole('article', { name: 'Μηνιαία συνδρομή' })).toHaveTextContent('€7')
  expect(screen.getByRole('article', { name: 'Ετήσια συνδρομή' })).toHaveTextContent(/Καλύτερη τιμή.*€59/)
  expect(screen.getByRole('link', { name: 'Επιστροφές' })).toHaveAttribute('href', '/refunds')
})

it('buys with the local provider and shows the new balance', async () => {
  let permanent = 0
  const api = fakeApi({
    getMe: vi.fn(async () => fakeMe(permanent)),
    fakeCheckout: vi.fn(async () => {
      permanent = 10
    }),
  })
  useAccount.getState().set(fakeMe(0))
  const user = userEvent.setup()
  renderShop(api)
  await user.click(await screen.findByRole('button', { name: 'Αγόρασε το πακέτο' }))
  expect(await screen.findByText('Έτοιμο!')).toBeInTheDocument()
  expect(screen.getByText(/Σου μένουν 10 τραγούδια/)).toBeInTheDocument()
  expect(api.fakeCheckout).toHaveBeenCalledWith('pack')
  expect(useAccount.getState().me?.credits?.total).toBe(10)
})

it('says so when the purchase cannot start', async () => {
  const api = fakeApi({ fakeCheckout: vi.fn(async () => { throw new ApiError('internal', 500) }) })
  const user = userEvent.setup()
  renderShop(api)
  await user.click(await screen.findByRole('button', { name: 'Αγόρασε το πακέτο' }))
  expect(await screen.findByText('Κάτι πήγε στραβά στον server.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Αγόρασε το πακέτο' })).toBeEnabled()
})

it('lets a subscriber buy packs only', async () => {
  useAccount.getState().set(fakeMe(2, { subscription: { plan: 'monthly', status: 'active', renewsAt: '2027-02-01T10:00:00Z', endsAt: null } }))
  renderShop()
  expect(await screen.findByRole('button', { name: 'Αγόρασε το πακέτο' })).toBeInTheDocument()
  expect(screen.getByRole('article', { name: 'Μηνιαία συνδρομή' })).toHaveTextContent('Το πλάνο σου')
  expect(screen.getByRole('article', { name: 'Ετήσια συνδρομή' })).toHaveTextContent('Έχεις ήδη συνδρομή')
  expect(screen.queryByRole('button', { name: 'Γίνε συνδρομητής' })).not.toBeInTheDocument()
})

it('shows Paddle prices, opens its checkout for the user and waits for the webhook', async () => {
  const { paddle, fire } = servePaddle()
  let live = false
  const subscribed = fakeMe(2, { subscription: { plan: 'monthly', status: 'active', renewsAt: '2027-02-01T10:00:00Z', endsAt: null } })
  const api = fakeApi({ getPlans: vi.fn(async () => paddlePlans), getMe: vi.fn(async () => (live ? subscribed : fakeMe())) })
  useAccount.getState().set(fakeMe())
  const user = userEvent.setup()
  renderShop(api)

  expect(await screen.findByText('€7.00')).toBeInTheDocument()
  expect(screen.getByRole('article', { name: 'Ετήσια συνδρομή' })).toHaveTextContent('—')
  expect(paddle.Environment.set).toHaveBeenCalledWith('sandbox')

  await user.click(screen.getAllByRole('button', { name: 'Γίνε συνδρομητής' })[0])
  await vi.waitFor(() => expect(paddle.Checkout.open).toHaveBeenCalled())
  expect(paddle.Checkout.open).toHaveBeenCalledWith({
    items: [{ priceId: 'pri_monthly', quantity: 1 }],
    customer: { email: 'me@example.com' },
    customData: { user_id: 'u1' },
    settings: { displayMode: 'overlay', theme: 'dark', locale: 'en', allowLogout: false },
  })
  expect(api.fakeCheckout).not.toHaveBeenCalled()

  live = true
  fire('checkout.completed')
  expect(await screen.findByText('Έτοιμο!')).toBeInTheDocument()
  expect(paddle.Checkout.close).toHaveBeenCalled()
  expect(useAccount.getState().me?.subscription?.plan).toBe('monthly')
})

it('goes back to the plans when the checkout is closed without paying', async () => {
  const { paddle, fire } = servePaddle()
  const api = fakeApi({ getPlans: vi.fn(async () => paddlePlans) })
  useAccount.getState().set(fakeMe())
  const user = userEvent.setup()
  renderShop(api)
  await user.click(await screen.findByRole('button', { name: 'Αγόρασε το πακέτο' }))
  await vi.waitFor(() => expect(paddle.Checkout.open).toHaveBeenCalled())
  expect(screen.getByText('Ανοίγω την πληρωμή…')).toBeInTheDocument()
  fire('checkout.closed')
  await vi.waitFor(() => expect(screen.queryByText('Ανοίγω την πληρωμή…')).not.toBeInTheDocument())
  expect(screen.getByRole('button', { name: 'Αγόρασε το πακέτο' })).toBeEnabled()
})

it('is polite when the confirmation takes too long', async () => {
  const { fire } = servePaddle()
  const api = fakeApi({ getPlans: vi.fn(async () => paddlePlans) })
  useAccount.getState().set(fakeMe())
  const user = userEvent.setup()
  render(<MemoryRouter><PlanShop api={api} wait={{ ...instant, timeoutMs: 4000 }} /></MemoryRouter>)
  await user.click(await screen.findByRole('button', { name: 'Αγόρασε το πακέτο' }))
  await vi.waitFor(() => expect(screen.getByText('Ανοίγω την πληρωμή…')).toBeInTheDocument())
  fire('checkout.completed')
  expect(await screen.findByText(/μπορεί να πάρει ένα λεπτό/)).toBeInTheDocument()
})

it('says when the plans cannot be loaded or nothing is on sale', async () => {
  const { unmount } = renderShop(fakeApi({ getPlans: vi.fn(async () => { throw new ApiError('network', 0) }) }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Δεν μπόρεσα να φορτώσω τα πλάνα.')
  unmount()
  renderShop(fakeApi({ getPlans: vi.fn(async () => ({ ...fakePlans, provider: 'none' as const, plans: [] })) }))
  expect(await screen.findByText('Οι αγορές δεν είναι διαθέσιμες ακόμα.')).toBeInTheDocument()
})
