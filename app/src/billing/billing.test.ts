import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Me, Plan } from '../api/types'
import { fakeMe, fakePlans } from '../test/fakeApi'
import { PADDLE_SRC, checkoutLocale, loadPaddle, onPaddleEvent, previewPrices, resetPaddleForTests, type Paddle } from './paddle'
import { planKey } from './PlanCards'
import { purchased, waitForPurchase } from './purchase'
import { withPrices } from './usePlans'

const [pack, monthly, yearly] = fakePlans.plans as [Plan, Plan, Plan]
const subscribed = (plan: string, status: 'active' | 'canceled' = 'active'): Me =>
  fakeMe(2, { subscription: { plan, status, renewsAt: '2027-02-01T10:00:00Z', endsAt: null } })

describe('plans', () => {
  it('names a plan by what it is, not by its id', () => {
    expect(planKey(pack)).toBe('pack')
    expect(planKey(monthly)).toBe('monthly')
    expect(planKey(yearly)).toBe('yearly')
    expect(planKey({ kind: 'subscription', interval: null })).toBe('monthly')
  })

  it('prices a plan from the server when it says so, else from Paddle, else not at all', () => {
    const response = { ...fakePlans, plans: [pack, { ...monthly, displayPrice: undefined }, { ...yearly, displayPrice: undefined }] }
    expect(withPrices(response, { pri_monthly: '€7.00' }).map((plan) => plan.price)).toEqual(['€9', '€7.00', null])
  })
})

describe('purchased', () => {
  it('sees a pack as more lasting songs', () => {
    expect(purchased(fakeMe(0), fakeMe(10), pack)).toBe(true)
    expect(purchased(fakeMe(2), fakeMe(2), pack)).toBe(false)
    expect(purchased(null, fakeMe(10), pack)).toBe(true)
  })

  it('sees a subscription once it is live on that plan', () => {
    expect(purchased(fakeMe(), subscribed('monthly'), monthly)).toBe(true)
    expect(purchased(fakeMe(), fakeMe(), monthly)).toBe(false)
    expect(purchased(fakeMe(), subscribed('monthly', 'canceled'), monthly)).toBe(false)
    expect(purchased(subscribed('monthly'), subscribed('monthly'), monthly)).toBe(false)
    expect(purchased(subscribed('monthly', 'canceled'), subscribed('monthly'), monthly)).toBe(true)
    expect(purchased(fakeMe(), subscribed('yearly'), monthly)).toBe(false)
  })
})

describe('waitForPurchase', () => {
  const sleep = vi.fn(async () => {})

  it('polls until the purchase shows', async () => {
    const answers = [fakeMe(0), fakeMe(0), fakeMe(10)]
    const getMe = vi.fn(async () => answers.shift() ?? fakeMe(10))
    await expect(waitForPurchase(getMe, fakeMe(0), pack, { sleep, intervalMs: 2000 })).resolves.toEqual(fakeMe(10))
    expect(getMe).toHaveBeenCalledTimes(3)
  })

  it('keeps going through a failed poll', async () => {
    const getMe = vi.fn<() => Promise<Me>>().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(fakeMe(10))
    await expect(waitForPurchase(getMe, fakeMe(0), pack, { sleep })).resolves.toEqual(fakeMe(10))
  })

  it('gives up after the time limit', async () => {
    const getMe = vi.fn(async () => fakeMe(0))
    await expect(waitForPurchase(getMe, fakeMe(0), pack, { sleep, intervalMs: 2000, timeoutMs: 6000 })).resolves.toBeNull()
    expect(getMe).toHaveBeenCalledTimes(4)
  })
})

describe('Paddle.js', () => {
  function stubPaddle(): Paddle & { fire: (name: string) => void } {
    let callback: ((event: { name?: string }) => void) | undefined
    return {
      Environment: { set: vi.fn() },
      Initialize: vi.fn((options) => {
        callback = options.eventCallback
      }),
      Checkout: { open: vi.fn(), close: vi.fn() },
      PricePreview: vi.fn(async () => ({
        data: { details: { lineItems: [{ price: { id: 'pri_pack' }, formattedTotals: { total: '€9.00' } }, { price: { id: 'pri_monthly' }, formattedTotals: { total: '€7.00' } }] } },
      })),
      fire: (name) => callback?.({ name }),
    }
  }

  // jsdom does not run external scripts: the stub plays the CDN and fires the load event.
  function serveScript(paddle: Paddle | null, ok = true) {
    return vi.spyOn(document.head, 'appendChild').mockImplementation((node) => {
      const script = node as HTMLScriptElement
      if (paddle) (window as unknown as { Paddle?: Paddle }).Paddle = paddle
      queueMicrotask(() => (ok ? script.onload : script.onerror)?.call(script, new Event(ok ? 'load' : 'error')))
      return node
    })
  }

  beforeEach(() => resetPaddleForTests())
  afterEach(() => {
    vi.restoreAllMocks()
    delete (window as unknown as { Paddle?: Paddle }).Paddle
  })

  it('injects the script once, picks the sandbox and initializes with the client token', async () => {
    const paddle = stubPaddle()
    const append = serveScript(paddle)
    const config = { environment: 'sandbox' as const, clientToken: 'test_123' }
    const [a, b] = await Promise.all([loadPaddle(config), loadPaddle(config)])
    expect(a).toBe(paddle)
    expect(b).toBe(paddle)
    expect(append).toHaveBeenCalledTimes(1)
    expect((append.mock.calls[0][0] as HTMLScriptElement).src).toBe(PADDLE_SRC)
    expect(paddle.Environment.set).toHaveBeenCalledWith('sandbox')
    expect(paddle.Initialize).toHaveBeenCalledTimes(1)
    expect(paddle.Initialize).toHaveBeenCalledWith(expect.objectContaining({ token: 'test_123' }))
  })

  it('leaves the environment alone when live, and passes events to listeners', async () => {
    const paddle = stubPaddle()
    serveScript(paddle)
    await loadPaddle({ environment: 'live', clientToken: 'live_123' })
    expect(paddle.Environment.set).not.toHaveBeenCalled()
    const seen: (string | undefined)[] = []
    const stop = onPaddleEvent((event) => seen.push(event.name))
    paddle.fire('checkout.completed')
    stop()
    paddle.fire('checkout.closed')
    expect(seen).toEqual(['checkout.completed'])
  })

  it('can be tried again after the script failed to load', async () => {
    const append = serveScript(null, false)
    await expect(loadPaddle({ environment: 'sandbox', clientToken: 't' })).rejects.toThrow('paddle_unavailable')
    append.mockRestore()
    const paddle = stubPaddle()
    serveScript(paddle)
    await expect(loadPaddle({ environment: 'sandbox', clientToken: 't' })).resolves.toBe(paddle)
  })

  it('reads the localized total of each price', async () => {
    const paddle = stubPaddle()
    await expect(previewPrices(paddle, ['pri_pack', 'pri_monthly'])).resolves.toEqual({ pri_pack: '€9.00', pri_monthly: '€7.00' })
    expect(paddle.PricePreview).toHaveBeenCalledWith({ items: [{ priceId: 'pri_pack', quantity: 1 }, { priceId: 'pri_monthly', quantity: 1 }] })
    await expect(previewPrices(paddle, [])).resolves.toEqual({})
  })

  it('opens the checkout in English for Greek, which Paddle does not have', () => {
    expect(checkoutLocale('el')).toBe('en')
    expect(checkoutLocale('en')).toBe('en')
  })
})
