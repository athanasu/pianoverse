import { useCallback, useEffect, useRef, useState } from 'react'
import { useLang, useMessages } from '../i18n/lang'
import { Check, PauseIcon, PlayIcon } from '../ui/icons'
import { chordsOf, press, remaining, startExercise, type ExerciseState } from './exercise'
import { useMidi } from './midi'
import { PianoKeys } from './PianoKeys'
import { Staff } from './Staff'
import type { KeyMark, LessonNote, Step, Task } from './types'
import type { PianoSound } from './usePianoSound'

const FLASH_MS = 380
const MISSES_BEFORE_HINT = 2

/** Where to light a note: its own key or, when any octave counts, one that is on screen. */
function visiblePitch(note: LessonNote, task: Task, ranges: [number, number][]): number {
  if (task.match === 'pitch') return note.pitch
  const [lo] = ranges[0]
  return lo + ((((note.pitch - lo) % 12) + 12) % 12)
}

function hintMarks(state: ExerciseState, ranges: [number, number][]): KeyMark[] {
  const task = state.tasks[state.task]
  return remaining(state).map((note) => ({
    pitch: visiblePitch(note, task, ranges),
    hand: note.hand ?? 'R',
    label: note.finger === undefined ? undefined : String(note.finger),
  }))
}

export function PlayStep({ step, sound, onDone }: { step: Extract<Step, { kind: 'play' }>; sound: PianoSound; onDone: () => void }) {
  const lang = useLang((s) => s.lang)
  const m = useMessages()
  const [state, setState] = useState(() => startExercise(typeof step.tasks === 'function' ? step.tasks(Math.random) : step.tasks))
  const latest = useRef(state)
  const [flash, setFlash] = useState<{ good: number[]; wrong: number | null }>({ good: [], wrong: null })
  const flashTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(flashTimer.current), [])

  const onKey = useCallback(
    (pitch: number) => {
      if (sound.playing) sound.stop()
      sound.playKey(pitch)
      // Two keys of a chord can arrive before React renders, so the next state builds on a ref.
      const before = latest.current
      const after = press(before, pitch)
      if (after === before) return
      latest.current = after
      setState(after)
      const isWrong = after.mistakes > before.mistakes
      setFlash((now) => (isWrong ? { good: [], wrong: pitch } : { good: [...now.good, pitch], wrong: null }))
      clearTimeout(flashTimer.current)
      flashTimer.current = setTimeout(() => setFlash({ good: [], wrong: null }), FLASH_MS)
      if (after.done) onDone()
    },
    [sound, onDone],
  )
  const midi = useMidi(onKey)

  const task = state.tasks[Math.min(state.task, state.tasks.length - 1)]
  const sequence = chordsOf(task.notes)
  const showHint = !state.done && (step.guided || state.misses >= MISSES_BEFORE_HINT)
  const marks = sound.playing ? sound.sounding.map(({ pitch, hand }) => ({ pitch, hand })) : showHint ? hintMarks(state, step.ranges) : []
  const canListen = step.guided || sequence.length > 1
  const tasksDone = state.done ? state.tasks.length : state.task
  const progress = state.tasks.length > 1 ? tasksDone / state.tasks.length : (state.done ? sequence.length : state.position) / sequence.length

  return (
    <>
      <h2 className="step-title">{step.title[lang]}</h2>
      <p className="step-intro">{step.intro[lang]}</p>
      <div className="play-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
        <span style={{ width: `${progress * 100}%` }} />
      </div>
      <div className={state.done ? 'prompt done' : 'prompt'} role="status">
        {state.done ? (
          <><span className="prompt-tick"><Check /></span><span>{state.mistakes === 0 ? m.learn.perfect : m.learn.finishedWith(state.mistakes)}</span></>
        ) : (
          <span>{task.prompt[lang]}</span>
        )}
      </div>
      {task.staff && !state.done && <div className="step-figure staff-figure"><Staff clef={task.staff} pitches={[task.notes[0].pitch]} /></div>}
      <div className="keyboards">
        {step.ranges.map((range, i) => {
          const hand = step.ranges.length > 1 ? (i === 0 ? m.learn.leftHand : m.learn.rightHand) : null
          return (
            <div key={range[0]} className="keyboard-row">
              {hand && <span className={i === 0 ? 'hand-tag left' : 'hand-tag right'}>{hand}</span>}
              <PianoKeys
                range={range}
                marks={marks}
                good={[...flash.good, ...state.held]}
                wrong={flash.wrong}
                label={hand ?? m.learn.keyboard}
                onPress={onKey}
              />
            </div>
          )
        })}
      </div>
      <div className="play-tools">
        {canListen && (
          <button type="button" className="listen-btn" onClick={() => (sound.playing ? sound.stop() : sound.playNotes(task.notes, step.bpm))}>
            {sound.playing ? <PauseIcon /> : <PlayIcon />}{sound.playing ? m.learn.stop : m.learn.listen}
          </button>
        )}
        {midi.status !== 'unsupported' && midi.status !== 'on' && (
          <button type="button" className="quiet-btn" onClick={() => void midi.connect()}>{m.learn.midi.off}</button>
        )}
      </div>
      {(midi.status === 'on' || midi.status === 'no_device' || midi.status === 'denied') && <p className="midi-note" role="status">{m.learn.midi[midi.status]}</p>}
    </>
  )
}
