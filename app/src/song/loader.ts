import { ApiError, getApi } from '../api/client'
import { productMode } from '../auth/mode'
import { signedIn } from '../auth/session'
import type { Song, SongSummary } from './types'

export type SongLoadErrorCode = 'network' | 'unauthorized' | 'not_found' | 'schema_mismatch'

export class SongLoadError extends Error {
  readonly code: SongLoadErrorCode

  constructor(code: SongLoadErrorCode) {
    super(code)
    this.name = 'SongLoadError'
    this.code = code
  }
}

type FetchLike = (url: string) => Promise<Response>

const REQUIRED = ['id', 'title', 'durationSec', 'sourceType', 'tempo', 'timeSignature', 'key', 'chords', 'arrangements']

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export function parseSong(data: unknown): Song {
  if (!isObject(data) || data.schemaVersion !== 1) throw new SongLoadError('schema_mismatch')
  if (REQUIRED.some((k) => !(k in data))) throw new SongLoadError('schema_mismatch')
  if (!Array.isArray(data.chords) || !isObject(data.arrangements) || !isObject(data.tempo)) {
    throw new SongLoadError('schema_mismatch')
  }
  return { warnings: [], ...data } as unknown as Song
}

export function songUrl(id: string): string {
  return `/songs/${encodeURIComponent(id)}/song.json`
}

async function getJson(url: string, fetchImpl: FetchLike): Promise<unknown> {
  let res: Response
  try {
    res = await fetchImpl(url)
  } catch {
    throw new SongLoadError('network')
  }
  if (res.status === 404) throw new SongLoadError('not_found')
  if (res.status === 401) throw new SongLoadError('unauthorized')
  if (!res.ok) throw new SongLoadError('network')
  try {
    return await res.json()
  } catch {
    throw new SongLoadError('schema_mismatch')
  }
}

async function fromApi<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call()
  } catch (e) {
    if (e instanceof ApiError && e.code === 'not_found') throw new SongLoadError('not_found')
    if (e instanceof ApiError && e.code === 'unauthorized') throw new SongLoadError('unauthorized')
    if (e instanceof ApiError && e.code === 'bad_response') throw new SongLoadError('schema_mismatch')
    throw new SongLoadError('network')
  }
}

export const DEMO_ID = 'demo'

// With accounts, a visitor who is not signed in has no library on the server: they get the demo that ships with the app.
function songsApi(id?: string) {
  const api = getApi()
  if (!api || !productMode()) return api
  return id === DEMO_ID || !signedIn() ? null : api
}

export async function loadStaticSong(id: string, fetchImpl: FetchLike = (u) => fetch(u)): Promise<Song> {
  return parseSong(await getJson(songUrl(id), fetchImpl))
}

export async function loadSong(id: string, fetchImpl: FetchLike = (u) => fetch(u)): Promise<Song> {
  const api = songsApi(id)
  return api ? parseSong(await fromApi(() => api.getSong(id))) : loadStaticSong(id, fetchImpl)
}

export async function loadIndex(fetchImpl: FetchLike = (u) => fetch(u)): Promise<SongSummary[]> {
  const api = songsApi()
  const data: unknown = api ? await fromApi(() => api.listSongs()) : await getJson('/songs/index.json', fetchImpl)
  if (!Array.isArray(data)) throw new SongLoadError('schema_mismatch')
  return data as SongSummary[]
}
