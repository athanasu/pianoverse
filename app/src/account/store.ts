import { create } from 'zustand'
import type { Api } from '../api/client'
import type { Me } from '../api/types'

interface AccountState {
  me: Me | null
  failed: boolean
  /** Fetches the account again; resolves to null when the request fails. */
  load: (api: Api) => Promise<Me | null>
  set: (me: Me) => void
  clear: () => void
}

export const useAccount = create<AccountState>((set) => ({
  me: null,
  failed: false,
  async load(api) {
    try {
      const me = await api.getMe()
      set({ me, failed: false })
      return me
    } catch {
      set({ failed: true })
      return null
    }
  },
  set: (me) => set({ me, failed: false }),
  clear: () => set({ me: null, failed: false }),
}))

/** Songs the user can still add, or null when there is no limit (or it is not known yet). */
export function songsLeft(me: Me | null): number | null {
  return me?.credits ? me.credits.total : null
}
