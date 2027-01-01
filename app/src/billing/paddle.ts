export const PADDLE_SRC = 'https://cdn.paddle.com/paddle/v2/paddle.js'

export interface PaddleEvent {
  name?: string
  data?: { transaction_id?: string }
}

export interface PaddleCheckoutOptions {
  items: { priceId: string; quantity: number }[]
  customer?: { email: string }
  customData: Record<string, string>
  settings: { displayMode: 'overlay'; theme: 'dark'; locale: string; allowLogout: boolean }
}

export interface PaddlePricePreview {
  data: { details: { lineItems: { price: { id: string }; formattedTotals: { total: string } }[] } }
}

export interface Paddle {
  Environment: { set(environment: 'sandbox' | 'production'): void }
  Initialize(options: { token: string; eventCallback: (event: PaddleEvent) => void }): void
  Checkout: { open(options: PaddleCheckoutOptions): void; close(): void }
  PricePreview(request: { items: { priceId: string; quantity: number }[] }): Promise<PaddlePricePreview>
}

export interface PaddleConfig {
  environment: 'sandbox' | 'live' | null
  clientToken: string
}

let ready: Promise<Paddle> | undefined
const listeners = new Set<(event: PaddleEvent) => void>()

export function onPaddleEvent(listener: (event: PaddleEvent) => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function inject(doc: Document): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = doc.createElement('script')
    script.src = PADDLE_SRC
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => {
      script.remove()
      reject(new Error('paddle_unavailable'))
    }
    doc.head.appendChild(script)
  })
}

/** Loads Paddle.js and initializes it. Paddle allows one Initialize per page, so the result is shared. */
export function loadPaddle(config: PaddleConfig, doc: Document = document): Promise<Paddle> {
  ready ??= inject(doc).then(() => {
    const paddle = (doc.defaultView as unknown as { Paddle?: Paddle } | null)?.Paddle
    if (!paddle) throw new Error('paddle_unavailable')
    if (config.environment === 'sandbox') paddle.Environment.set('sandbox')
    paddle.Initialize({ token: config.clientToken, eventCallback: (event) => listeners.forEach((listener) => listener(event)) })
    return paddle
  })
  // A blocked or offline script must not poison later attempts.
  ready.catch(() => {
    ready = undefined
  })
  return ready
}

export function resetPaddleForTests(): void {
  ready = undefined
  listeners.clear()
}

/** Localized price text per price id, as Paddle shows it to this visitor. */
export async function previewPrices(paddle: Paddle, priceIds: string[]): Promise<Record<string, string>> {
  if (priceIds.length === 0) return {}
  const preview = await paddle.PricePreview({ items: priceIds.map((priceId) => ({ priceId, quantity: 1 })) })
  const prices: Record<string, string> = {}
  for (const line of preview.data.details.lineItems) prices[line.price.id] = line.formattedTotals.total
  return prices
}

// Paddle's checkout has no Greek; English is the closest for Greek speakers.
export const checkoutLocale = (lang: string): string => (lang === 'el' ? 'en' : lang)
