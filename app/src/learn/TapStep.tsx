import { useCallback, useEffect, useRef, useState } from 'react'
import { useLang, useMessages } from '../i18n/lang'
import { scoreTaps, TAP_WINDOW_SEC } from './exercise'
import type { Step } from './types'
import type { PianoSound } from './usePianoSound'

const COUNT_IN = 4
const PASS_SHARE = 0.8
const MAX_EXTRA_TAPS = 2
const CLICK = 96
const BAR_CLICK = 103

type Phase = { name: 'ready' } | { name: 'running'; beat: number } | { name: 'scored'; hits: boolean[]; passed: boolean }

export function TapStep({ step, sound, onDone }: { step: Extract<Step, { kind: 'tap' }>; sound: PianoSound; onDone: () => void }) {
  const lang = useLang((s) => s.lang)
  const m = useMessages()
  const [phase, setPhase] = useState<Phase>({ name: 'ready' })
  const [pressed, setPressed] = useState(false)
  const startedAt = useRef(0)
  const taps = useRef<number[]>([])
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const beatSec = 60 / step.bpm
  const running = phase.name === 'running'

  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const start = () => {
    timers.current.forEach(clearTimeout)
    taps.current = []
    startedAt.current = performance.now() + COUNT_IN * beatSec * 1000
    setPhase({ name: 'running', beat: -COUNT_IN })
    timers.current = Array.from({ length: COUNT_IN + step.beats }, (_, i) =>
      setTimeout(() => {
        setPhase({ name: 'running', beat: i - COUNT_IN })
        sound.playKey(i % 4 === 0 ? BAR_CLICK : CLICK, 0.08, 0.5)
      }, i * beatSec * 1000),
    )
    const end = (COUNT_IN + step.beats) * beatSec + TAP_WINDOW_SEC
    timers.current.push(
      setTimeout(() => {
        const { hits, extra } = scoreTaps(step.onsets.map((beat) => beat * beatSec), taps.current)
        const passed = hits.filter(Boolean).length >= PASS_SHARE * hits.length && extra <= MAX_EXTRA_TAPS
        setPhase({ name: 'scored', hits, passed })
        if (passed) onDone()
      }, end * 1000),
    )
  }

  const tap = useCallback(() => {
    const at = (performance.now() - startedAt.current) / 1000
    if (at > -TAP_WINDOW_SEC) taps.current.push(at)
    setPressed(true)
    timers.current.push(setTimeout(() => setPressed(false), 90))
  }, [])

  useEffect(() => {
    if (!running) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return
      e.preventDefault()
      tap()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [running, tap])

  const beat = phase.name === 'running' ? phase.beat : null
  const status =
    phase.name === 'scored'
      ? phase.passed ? m.learn.rhythmPassed : m.learn.rhythmRetry(phase.hits.filter(Boolean).length, phase.hits.length)
      : beat !== null && beat < 0 ? String(beat + COUNT_IN + 1) : beat !== null ? m.learn.tapNow : m.learn.tapReady

  return (
    <>
      <h2 className="step-title">{step.title[lang]}</h2>
      <p className="step-intro">{step.intro[lang]}</p>
      <div className="beat-track" aria-hidden="true">
        {Array.from({ length: step.beats }, (_, i) => <span key={i} className={`beat-cell ${i % 4 === 0 ? 'bar-start' : ''} ${beat === i ? 'now' : ''}`} style={{ left: `${(i / step.beats) * 100}%`, width: `${100 / step.beats}%` }}>{(i % 4) + 1}</span>)}
        {step.onsets.map((onset, i) => {
          const result = phase.name === 'scored' ? (phase.hits[i] ? 'hit' : 'missed') : ''
          const next = step.onsets[i + 1] ?? step.beats
          return <span key={onset} className={`onset ${result}`} style={{ left: `${(onset / step.beats) * 100}%`, width: `calc(${((next - onset) / step.beats) * 100}% - 4px)` }} />
        })}
      </div>
      <p className={phase.name === 'scored' && phase.passed ? 'prompt done' : 'prompt'} role="status">{status}</p>
      <button
        type="button"
        className={pressed ? 'tap-pad pressed' : 'tap-pad'}
        onPointerDown={running ? tap : undefined}
        onClick={running ? undefined : start}
      >
        {running ? m.learn.tap : phase.name === 'scored' ? m.learn.tryAgain : m.learn.start}
      </button>
    </>
  )
}
