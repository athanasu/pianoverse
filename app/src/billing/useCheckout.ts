import { useCallback, useEffect, useRef, useState } from 'react'
import { useAccount } from '../account/store'
import { ApiError, type Api } from '../api/client'
import type { Me, Plan, PlansResponse } from '../api/types'
import { useLang } from '../i18n/lang'
import { checkoutLocale, loadPaddle, onPaddleEvent } from './paddle'
import { waitForPurchase, type WaitOptions } from './purchase'

export type CheckoutState =
  | { phase: 'idle' }
  | { phase: 'opening' | 'confirming' | 'done' | 'slow'; plan: Plan }
  | { phase: 'error'; code: string }

export function useCheckout(api: Api, catalog: PlansResponse | null, wait: WaitOptions = {}) {
  const [state, setState] = useState<CheckoutState>({ phase: 'idle' })
  const lang = useLang((s) => s.lang)
  const alive = useRef(true)
  const stopListening = useRef<(() => void) | undefined>(undefined)
  const waitRef = useRef(wait)
  waitRef.current = wait

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      stopListening.current?.()
    }
  }, [])

  const update = (next: CheckoutState) => {
    if (alive.current) setState(next)
  }

  const confirm = useCallback(async (plan: Plan, before: Me | null) => {
    update({ phase: 'confirming', plan })
    const me = await waitForPurchase(() => api.getMe(), before, plan, waitRef.current)
    if (me) useAccount.getState().set(me)
    update({ phase: me ? 'done' : 'slow', plan })
  }, [api])

  const buy = useCallback(async (plan: Plan) => {
    if (!catalog) return
    const before = useAccount.getState().me
    update({ phase: 'opening', plan })
    try {
      if (catalog.provider === 'fake') {
        await api.fakeCheckout(plan.id)
        await confirm(plan, before)
        return
      }
      if (catalog.provider !== 'paddle' || !catalog.clientToken || !before) throw new ApiError('billing_unavailable', 0)
      const paddle = await loadPaddle({ environment: catalog.environment, clientToken: catalog.clientToken })
      stopListening.current?.()
      stopListening.current = onPaddleEvent((event) => {
        if (event.name === 'checkout.completed') {
          stopListening.current?.()
          paddle.Checkout.close()
          void confirm(plan, before)
        } else if (event.name === 'checkout.closed') {
          stopListening.current?.()
          update({ phase: 'idle' })
        }
      })
      paddle.Checkout.open({
        items: [{ priceId: plan.priceId, quantity: 1 }],
        ...(before.user.email ? { customer: { email: before.user.email } } : {}),
        customData: { user_id: before.user.id },
        // The email stays the account's: the server links the Paddle customer to the account only when they match.
        settings: { displayMode: 'overlay', theme: 'dark', locale: checkoutLocale(lang), allowLogout: false },
      })
    } catch (e) {
      update({ phase: 'error', code: e instanceof ApiError ? e.code : 'billing_unavailable' })
    }
  }, [api, catalog, confirm, lang])

  const reset = useCallback(() => setState({ phase: 'idle' }), [])
  return { state, buy, reset }
}
