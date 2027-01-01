import { useEffect, useId, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { songsLeft, useAccount } from '../account/store'
import { ApiError, getApi } from '../api/client'
import type { Job } from '../api/types'
import { usePoll } from '../api/usePoll'
import { productMode } from '../auth/mode'
import { useLang, useMessages } from '../i18n/lang'
import { keyName } from '../i18n/music'
import { DEMO_ID, SongLoadError, loadIndex, type SongLoadErrorCode } from '../song/loader'
import type { SongSummary } from '../song/types'
import { LESSONS } from '../learn/course'
import { useProgress } from '../learn/progress'
import { formatTime } from '../player/timeline'
import { handOff } from '../newsong/handoff'
import { Logo } from '../ui/Brand'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { DropOverlay } from '../ui/DropOverlay'
import { Alert, ChevronRight, Mic, PlayIcon, SongsIcon, Trash, Upload, UserIcon } from '../ui/icons'
import { LangSwitch } from '../ui/LangSwitch'
import { useFileDrop } from '../ui/useFileDrop'
import { FailedJobCard, JobCard } from './JobCards'

export const JOBS_POLL_MS = 2000

function Thumb({ seed }: { seed: string }) {
  let h = 7
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) % 997
  return (
    <span className="thumb-roll" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => {
        const height = 10 + ((h * (i + 3)) % 22)
        const top = 6 + ((h * (i + 1) * 5) % (44 - height))
        return <span key={i} className={i % 2 === 0 ? 'bar left' : 'bar right'} style={{ left: 4 + i * 10, top, height }} />
      })}
    </span>
  )
}

function SongCard({ song, onDelete }: { song: SongSummary; onDelete?: () => void }) {
  const m = useMessages()
  const lang = useLang((s) => s.lang)
  const link = (
    <Link to={`/song/${encodeURIComponent(song.id)}`} className={onDelete ? 'song-main' : 'song-card'}>
      <Thumb seed={song.id} />
      <span className="song-body">
        <span className="song-title">{song.title}</span>
        <span className="song-meta">{`${keyName(song.key.tonic, song.key.mode, lang)} · ${Math.round(song.bpm)} BPM · ${formatTime(song.durationSec)}`}</span>
        <span className="song-chords">
          {song.chords.slice(0, 4).map((c, i) => <span key={`${c}-${i}`} className="chip">{c}</span>)}
        </span>
      </span>
      <span className="song-tag">{m.library.sourceType[song.sourceType]}</span>
    </Link>
  )
  if (!onDelete) return link
  return (
    <div className="song-card with-delete">
      {link}
      <button type="button" className="icon-btn song-delete" aria-label={m.library.deleteSong(song.title)} onClick={onDelete}><Trash /></button>
    </div>
  )
}

/** The way in: record, browse for a file, or drop one anywhere on the page. */
function AddSong({ onFile }: { onFile: (file: File) => void }) {
  const m = useMessages()
  const inputId = useId()
  return (
    <section className="add-card">
      <h2 className="add-title">{m.library.addTitle}</h2>
      <p className="add-text">{m.library.addText}</p>
      <div className="add-actions">
        <Link to="/new" className="add-btn primary"><Mic />{m.newSong.record}</Link>
        <input
          id={inputId}
          className="sr-only"
          type="file"
          accept="audio/*"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) onFile(file)
            e.target.value = ''
          }}
        />
        <label htmlFor={inputId} className="add-btn"><Upload />{m.newSong.file}</label>
      </div>
      <p className="add-drop">{m.library.addDrop}</p>
    </section>
  )
}

function LearnCard() {
  const m = useMessages()
  const lang = useLang((s) => s.lang)
  const done = useProgress((s) => s.done)
  const next = LESSONS.find((lesson) => !done.includes(lesson.id))
  const started = LESSONS.some((lesson) => done.includes(lesson.id))
  return (
    <Link to="/learn" className="learn-card">
      <span className="learn-keys" aria-hidden="true"><i /><i /><i /><i /><i /></span>
      <span className="song-body">
        <span className="learn-card-title">{m.learn.title}</span>
        <span className="learn-card-text">{started && next ? `${m.learn.nextUp} ${next.title[lang]}` : m.learn.cardText}</span>
      </span>
      <ChevronRight />
    </Link>
  )
}

export function LibraryScreen() {
  const m = useMessages()
  const navigate = useNavigate()
  const api = useMemo(() => getApi(), [])
  const jobs = usePoll(() => (api ? api.listJobs() : Promise.resolve<Job[]>([])), JOBS_POLL_MS, { enabled: api !== null })
  const [dismissed, setDismissed] = useState<string[]>([])
  const [reload, setReload] = useState(0)
  const [state, setState] = useState<{ songs?: SongSummary[]; error?: SongLoadErrorCode }>({})
  const product = productMode()
  const me = useAccount((s) => s.me)
  const left = songsLeft(me)
  const [deleting, setDeleting] = useState<{ song: SongSummary; status: 'asking' | 'busy' | 'failed' } | null>(null)

  const visible = (jobs.data ?? []).filter((job) => !dismissed.includes(job.id))
  const active = visible.filter((job) => job.status !== 'failed' && job.status !== 'done')
  const failed = visible.filter((job) => job.status === 'failed')
  const activeKey = active.map((job) => job.id).join(',')

  // Reloads whenever the set of running jobs changes, so a finished job turns into a song card.
  useEffect(() => {
    let alive = true
    loadIndex().then(
      (songs) => alive && setState({ songs }),
      (e: unknown) => alive && setState({ error: e instanceof SongLoadError ? e.code : 'network' }),
    )
    // A job that finished or failed has also changed how many songs are left.
    if (product && api) void useAccount.getState().load(api)
    return () => {
      alive = false
    }
  }, [activeKey, reload, product, api])

  const retry = () => {
    setReload((n) => n + 1)
    jobs.refresh()
  }
  const dismiss = (id: string) => {
    setDismissed((ids) => [...ids, id])
    // Hidden at once; if the DELETE fails the card simply comes back on the next visit.
    void api?.dismissJob(id).catch(() => undefined)
  }
  const deleteSong = async () => {
    if (!api || !deleting) return
    const { song } = deleting
    setDeleting({ song, status: 'busy' })
    try {
      await api.deleteSong(song.id)
      setState((s) => ({ ...s, songs: s.songs?.filter((other) => other.id !== song.id) }))
      setDeleting(null)
    } catch {
      setDeleting({ song, status: 'failed' })
    }
  }
  const addFile = (file: File) => {
    handOff(file)
    navigate('/new')
  }
  const dragging = useFileDrop(addFile, api !== null)
  const unauthorized = state.error === 'unauthorized' || (jobs.error instanceof ApiError && jobs.error.code === 'unauthorized')
  const serverDown = api !== null && state.error === 'network' && !unauthorized

  return (
    <div className="library home">
      <header className="lib-header">
        <Logo />
        <h1 className="wordmark">Pianoverse</h1>
        {product ? (
          <>
            {left !== null && (
              <Link to="/plans" className={`songs-pill${left === 0 ? ' empty' : ''}`} aria-label={m.plans.songsLeft(left)}>
                <SongsIcon />{m.plans.songs(left)}
              </Link>
            )}
            <Link to="/account" className="icon-btn outlined" aria-label={m.account.title}><UserIcon /></Link>
          </>
        ) : (
          <LangSwitch />
        )}
      </header>
      <div className="lib-columns">
        <div className="lib-side">
          {api ? <AddSong onFile={addFile} /> : <p className="demo-note"><Alert /><span>{m.library.demo}</span></p>}
          <LearnCard />
        </div>
        <div className="lib-main">
          <h2 className="section-label">{m.library.yourSongs}</h2>
          {serverDown && (
            <div className="server-down" role="alert">
              <Alert />
              <span>{m.library.serverDown}</span>
              <button type="button" className="text-btn" onClick={retry}>{m.common.retry}</button>
            </div>
          )}
          {unauthorized && (
            <div className="server-down" role="alert">
              <Alert />
              <span>{m.apiErrors.unauthorized}</span>
              <button type="button" className="text-btn" onClick={retry}>{m.common.retry}</button>
            </div>
          )}
          {state.error && !serverDown && !unauthorized && <p className="lib-note">{m.errors[state.error]}</p>}
          {state.songs?.length === 0 && (
            <div className="empty-songs">
              {visible.length === 0 && (
                <>
                  <span className="empty-art" aria-hidden="true"><i /><i /><i /><i /><i /></span>
                  <p className="lib-note">{m.library.empty}</p>
                </>
              )}
              {product && <Link to={`/song/${DEMO_ID}`} className="demo-link"><PlayIcon />{m.library.tryDemo}</Link>}
            </div>
          )}
          <ul className="song-list">
            {active.map((job) => <li key={job.id}><JobCard job={job} /></li>)}
            {failed.map((job) => <li key={job.id}><FailedJobCard job={job} onDismiss={() => dismiss(job.id)} /></li>)}
            {state.songs?.map((song) => (
              <li key={song.id}><SongCard song={song} onDelete={product ? () => setDeleting({ song, status: 'asking' }) : undefined} /></li>
            ))}
          </ul>
        </div>
      </div>
      {deleting && (
        <ConfirmDialog
          title={m.library.deleteTitle}
          text={m.library.deleteText(deleting.song.title)}
          confirmLabel={m.library.deleteCta}
          busy={deleting.status === 'busy'}
          error={deleting.status === 'failed' ? m.library.deleteFailed : null}
          onConfirm={() => void deleteSong()}
          onCancel={() => setDeleting(null)}
        />
      )}
      {dragging && <DropOverlay />}
    </div>
  )
}
