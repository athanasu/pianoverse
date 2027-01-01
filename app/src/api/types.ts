import type { Key, SourceType } from '../song/types'

export type JobStatus = 'queued' | 'separating' | 'analyzing' | 'melody' | 'arranging' | 'done' | 'failed'
export type ActiveJobStatus = Exclude<JobStatus, 'done' | 'failed'>
export type JobSource = 'recording' | 'file'
export type Mode = 'auto' | SourceType
export type ApiErrorCode = string

export const MODES: Mode[] = ['auto', 'vocal', 'instrumental', 'solo_piano']

export interface JobPreview {
  key: Key
  bpm: number
  timeSignature: [number, number]
  chords: string[]
}

export interface Job {
  id: string
  title: string
  status: JobStatus
  progress: number
  source: JobSource
  durationSec: number
  createdAt: string
  songId?: string
  preview?: JobPreview
  error?: { code: ApiErrorCode; message: string }
}

export interface CreateJobInput {
  audio: Blob
  filename: string
  title: string
  mode: Mode
  source: JobSource
}

export type BillingProvider = 'paddle' | 'fake' | 'none'

export interface Plan {
  id: string
  kind: 'pack' | 'subscription'
  songs: number
  interval: 'month' | 'year' | null
  priceId: string
  /** Only the local fake provider sends it; real prices come from Paddle, localized. */
  displayPrice?: string
}

export interface PlansResponse {
  provider: BillingProvider
  environment: 'sandbox' | 'live' | null
  clientToken: string | null
  freeSongs: number
  plans: Plan[]
}

export interface Credits {
  total: number
  permanent: number
  subscription: { remaining: number; allowance: number; resetsAt: string } | null
}

export type SubscriptionStatus = 'active' | 'trialing' | 'past_due' | 'paused' | 'canceled'

export interface Subscription {
  plan: string
  status: SubscriptionStatus
  renewsAt: string | null
  endsAt: string | null
}

export interface Me {
  user: { id: string; email: string | null }
  accounts: boolean
  /** null means unlimited: the server runs without accounts. */
  credits: Credits | null
  subscription: Subscription | null
}
