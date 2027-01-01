import { useEffect, useMemo, useState } from 'react'
import { useLang, useMessages } from '../i18n/lang'
import { ChordLane } from '../player/ChordLane'
import { keyboardRange } from '../player/keyboard'
import { PianoRoll } from '../player/PianoRoll'
import { TransportClock } from '../player/transport'
import { DEMO_ID, loadStaticSong } from '../song/loader'
import { availableLevels, type Level, type Song } from '../song/types'

const STILL_AT_SEC = 4

const prefersStill = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The real player, silent and on a loop, showing the demo song: what the app does, before any words. */
export function HeroStage() {
  const m = useMessages()
  const lang = useLang((s) => s.lang)
  const [song, setSong] = useState<Song | null>(null)
  const [picked, setPicked] = useState<Level>('medium')

  useEffect(() => {
    let alive = true
    loadStaticSong(DEMO_ID).then((loaded) => alive && setSong(loaded), () => undefined)
    return () => {
      alive = false
    }
  }, [])

  const clock = useMemo(() => (song ? new TransportClock(song.durationSec) : null), [song])
  useEffect(() => {
    if (!clock || !song) return
    clock.setLoop({ a: 0, b: song.durationSec })
    if (prefersStill()) clock.seek(STILL_AT_SEC)
    else clock.play()
    return () => clock.pause()
  }, [clock, song])

  const levels = useMemo(() => (song ? availableLevels(song) : []), [song])
  const level = levels.includes(picked) ? picked : levels[0]
  const range = useMemo(
    () => keyboardRange(song ? Object.values(song.arrangements).flatMap((a) => a?.notes.map((n) => n.pitch) ?? []) : []),
    [song],
  )

  return (
    <figure className="hero-stage">
      <div className="hero-stage-top">
        {song && clock ? <ChordLane clock={clock} chords={song.chords} /> : <span className="chord-lane" />}
        {levels.length > 1 && (
          <div className="segmented hero-levels" role="group" aria-label={m.player.levelGroup}>
            {levels.map((l) => (
              <button key={l} type="button" aria-pressed={l === level} onClick={() => setPicked(l)}>{m.player.levels[l]}</button>
            ))}
          </div>
        )}
      </div>
      <div className="hero-roll">
        {song && clock && level && (
          <PianoRoll
            clock={clock}
            tempo={song.tempo}
            notes={song.arrangements[level]?.notes ?? []}
            lo={range[0]}
            hi={range[1]}
            label={m.player.rollLabel}
            getView={() => ({ hands: { L: true, R: true }, names: false, lang })}
          />
        )}
      </div>
      <figcaption className="hero-caption">
        <span className="hand-dot left" />
        <span className="hand-dot right" />
        {m.welcome.stageCaption}
      </figcaption>
    </figure>
  )
}
