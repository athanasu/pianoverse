import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useMessages } from '../i18n/lang'
import { LeftHand, LoopIcon, NamesIcon, PauseIcon, PlayIcon, RightHand } from '../ui/icons'
import { useClockTime } from './hooks'
import { SpeedControl } from './SpeedControl'
import { usePlayer } from './store'
import { defaultLoop, formatTime, moveLoopEdge, xToTime } from './timeline'
import type { PlaybackClock } from './transport'
import type { Loop } from './types'

const LOOP_HINT_MS = 7000

interface LoopHandleProps {
  edge: 'a' | 'b'
  loop: Loop
  duration: number
  label: string
  timeAt: (clientX: number) => number
  onLoop: (loop: Loop) => void
  onAdjusted: () => void
}

/** One end of the loop, as a flag on the timeline that can be dragged or moved with the arrow keys. */
function LoopHandle({ edge, loop, duration, label, timeAt, onLoop, onAdjusted }: LoopHandleProps) {
  const dragging = useRef(false)
  const at = loop[edge]
  const move = (t: number) => {
    onLoop(moveLoopEdge(loop, edge, t, duration))
    onAdjusted()
  }
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = e.shiftKey ? 5 : 1
    if (e.key === 'ArrowLeft') move(at - step)
    if (e.key === 'ArrowRight') move(at + step)
  }
  return (
    <button
      type="button"
      className={`loop-handle ${edge}`}
      role="slider"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(at)}
      aria-valuetext={formatTime(at)}
      style={{ left: `${(duration > 0 ? at / duration : 0) * 100}%` }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId)
        dragging.current = true
      }}
      onPointerMove={(e) => dragging.current && move(timeAt(e.clientX))}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
      onKeyDown={onKeyDown}
    >
      <span>{edge.toUpperCase()}</span>
    </button>
  )
}

interface TimelineProps {
  position: number
  duration: number
  loop: Loop | null
  label: string
  onSeek: (t: number) => void
  onLoop: (loop: Loop) => void
}

function Timeline({ position, duration, loop, label, onSeek, onLoop }: TimelineProps) {
  const m = useMessages()
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x0: number; t0: number; moved: boolean } | null>(null)
  const [preview, setPreview] = useState<Loop | null>(null)
  // The hint is for the first loop of a visit: it goes once the player has moved a flag, or has had time to read it.
  const [adjusted, setAdjusted] = useState(false)
  const looping = loop !== null
  useEffect(() => {
    if (!looping || adjusted) return
    const timer = setTimeout(() => setAdjusted(true), LOOP_HINT_MS)
    return () => clearTimeout(timer)
  }, [looping, adjusted])
  const timeAt = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect()
    return r ? xToTime(clientX - r.left, r.width, duration) : 0
  }
  const pct = (t: number) => `${(duration > 0 ? t / duration : 0) * 100}%`
  const shown = preview ?? loop

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = { x0: e.clientX, t0: timeAt(e.clientX), moved: false }
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    if (Math.abs(e.clientX - d.x0) > 8) d.moved = true
    if (d.moved) {
      const t = timeAt(e.clientX)
      setPreview({ a: Math.min(d.t0, t), b: Math.max(d.t0, t) })
    }
  }
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    drag.current = null
    if (d?.moved) {
      const t = timeAt(e.clientX)
      onLoop({ a: Math.min(d.t0, t), b: Math.max(d.t0, t) })
      setAdjusted(true)
    } else if (d) onSeek(timeAt(e.clientX))
    setPreview(null)
  }
  const onPointerCancel = () => {
    drag.current = null
    setPreview(null)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') onSeek(position - 5)
    if (e.key === 'ArrowRight') onSeek(position + 5)
  }

  return (
    <div className="timeline-wrap">
      <div
        ref={ref}
        className="timeline"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(position)}
        aria-valuetext={formatTime(position)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onKeyDown={onKeyDown}
      >
        <div className="track">
          {shown && <div className="loop-region" style={{ left: pct(shown.a), width: pct(shown.b - shown.a) }} />}
          <div className="progress" style={{ width: pct(position) }} />
          <div className="thumb" style={{ left: pct(position) }} />
        </div>
      </div>
      {loop && !preview && (
        <>
          <LoopHandle edge="a" loop={loop} duration={duration} label={m.player.loopStart} timeAt={timeAt} onLoop={onLoop} onAdjusted={() => setAdjusted(true)} />
          <LoopHandle edge="b" loop={loop} duration={duration} label={m.player.loopEnd} timeAt={timeAt} onLoop={onLoop} onAdjusted={() => setAdjusted(true)} />
          {!adjusted && <div className="loop-hint" role="status">{m.player.loopDrag}</div>}
        </>
      )}
    </div>
  )
}

interface Props { clock: PlaybackClock; duration: number; playing: boolean; onTogglePlay: () => void }

export function Controls({ clock, duration, playing, onTogglePlay }: Props) {
  const m = useMessages()
  const t = useClockTime(clock)
  const { hands, loop, names } = usePlayer(useShallow((s) => ({ hands: s.hands, loop: s.loop, names: s.names })))
  const { toggleHand, setLoop, toggleNames } = usePlayer.getState()

  return (
    <div className="controls">
      <button type="button" className="play-btn" aria-label={playing ? m.player.pause : m.player.play} onClick={onTogglePlay}>
        {playing ? <PauseIcon /> : <PlayIcon />}
      </button>
      <span className="time">{`${formatTime(t)} / ${formatTime(duration)}`}</span>
      <Timeline position={t} duration={duration} loop={loop} label={m.player.timeline} onSeek={(x) => clock.seek(x)} onLoop={setLoop} />
      <button type="button" className="ctl" aria-pressed={loop !== null} aria-label={m.player.loop} title={m.player.loopHint}
        onClick={() => setLoop(loop ? null : defaultLoop(clock.now(), duration))}><LoopIcon /><span className="ctl-label">{m.player.loopShort}</span></button>
      <SpeedControl />
      <button type="button" className="ctl hand left" aria-pressed={hands.L} aria-label={m.player.leftHand} title={m.player.handHint} onClick={() => toggleHand('L')}>
        <LeftHand /><span className="ctl-label">{m.player.leftShort}</span>
      </button>
      <button type="button" className="ctl hand right" aria-pressed={hands.R} aria-label={m.player.rightHand} title={m.player.handHint} onClick={() => toggleHand('R')}>
        <RightHand /><span className="ctl-label">{m.player.rightShort}</span>
      </button>
      <button type="button" className="ctl" aria-pressed={names} aria-label={m.player.noteNames} title={m.player.noteNamesHint} onClick={toggleNames}>
        <NamesIcon /><span className="ctl-label">{m.player.noteNamesShort}</span>
      </button>
    </div>
  )
}
