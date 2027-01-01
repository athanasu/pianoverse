import { useLang, useMessages } from '../i18n/lang'
import { PauseIcon, PlayIcon } from '../ui/icons'
import { PianoKeys } from './PianoKeys'
import { Staff } from './Staff'
import type { Figure, KeyMark, LessonNote, Localized, Step } from './types'
import type { PianoSound } from './usePianoSound'

function NoteValue({ beats }: { beats: number }) {
  const filled = beats <= 1
  return (
    <svg className="note-value" viewBox="0 0 34 48" aria-hidden="true">
      <ellipse cx="13" cy="39" rx="7.4" ry="5.2" transform="rotate(-20 13 39)" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.4" />
      {beats < 4 && <path d="M19.8 37V6" stroke="currentColor" strokeWidth="2.2" />}
      {beats === 0.5 && <path d="M19.8 6c1 8 9 9 7 19" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />}
    </svg>
  )
}

function RhythmFigure({ values }: { values: { beats: number; count: Localized }[] }) {
  const lang = useLang((s) => s.lang)
  return (
    <ul className="rhythm-figure">
      {values.map(({ beats, count }) => (
        <li key={beats}>
          <NoteValue beats={beats} />
          <span className="rhythm-bar"><span style={{ width: `${(beats / 4) * 100}%` }} /></span>
          <span className="rhythm-count">{count[lang]}</span>
        </li>
      ))}
    </ul>
  )
}

function FigureView({ figure, sounding }: { figure: Figure; sounding: LessonNote[] }) {
  if (figure.type === 'rhythm') return <RhythmFigure values={figure.values} />
  if (figure.type === 'staff') return <Staff clef={figure.clef} pitches={figure.pitches} names={figure.names} />
  return <PianoKeys range={figure.range} marks={figure.marks} names={figure.names} good={sounding.map((n) => n.pitch)} />
}

/** An example without its own picture is shown on the keys it uses. */
function rangeOf(notes: LessonNote[]): [number, number] {
  const pitches = notes.map((n) => n.pitch)
  const lo = Math.floor(Math.min(...pitches) / 12) * 12
  return [lo, Math.max(lo + 12, Math.ceil(Math.max(...pitches) / 12) * 12)]
}

export function ReadStep({ step, sound }: { step: Extract<Step, { kind: 'read' }>; sound: PianoSound }) {
  const lang = useLang((s) => s.lang)
  const m = useMessages()
  const { listen } = step
  const soundingMarks: KeyMark[] = sound.sounding.map(({ pitch, hand }) => ({ pitch, hand }))
  return (
    <>
      <h2 className="step-title">{step.title[lang]}</h2>
      {step.figure && <div className="step-figure"><FigureView figure={step.figure} sounding={sound.sounding} /></div>}
      {!step.figure && listen && <div className="step-figure"><PianoKeys range={rangeOf(listen)} marks={soundingMarks} /></div>}
      <div className="lesson-text">
        {step.body.map((paragraph) => <p key={paragraph.en}>{paragraph[lang]}</p>)}
      </div>
      {listen && (
        <button type="button" className="listen-btn" onClick={() => (sound.playing ? sound.stop() : sound.playNotes(listen, step.bpm))}>
          {sound.playing ? <PauseIcon /> : <PlayIcon />}{sound.playing ? m.learn.stop : m.learn.listen}
        </button>
      )}
    </>
  )
}
