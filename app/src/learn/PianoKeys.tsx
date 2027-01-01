import { useLang } from '../i18n/lang'
import { noteName } from '../i18n/music'
import { layoutKeyboard, type KeyRect } from '../player/keyboard'
import type { KeyMark } from './types'

export interface PianoKeysProps {
  range: [number, number]
  marks?: KeyMark[]
  /** Print every white key's name, not only the C's. */
  names?: boolean
  good?: number[]
  wrong?: number | null
  label?: string
  /** Leave out for a picture that cannot be played. */
  onPress?: (pitch: number) => void
}

// With more keys than this, names only fit on the marked ones on a phone.
const ROOMY_WHITE_KEYS = 11

export function PianoKeys({ range: [lo, hi], marks = [], names = false, good = [], wrong = null, label, onPress }: PianoKeysProps) {
  const lang = useLang((s) => s.lang)
  const { whites, blacks } = layoutKeyboard(lo, hi, 100)
  const narrow = whites.length > ROOMY_WHITE_KEYS

  const renderKey = ({ pitch, black, x, w }: KeyRect) => {
    const mark = marks.find((candidate) => candidate.pitch === pitch)
    const state = wrong === pitch ? 'wrong' : good.includes(pitch) ? 'good' : mark ? `mark ${mark.hand === 'L' ? 'left' : 'right'}` : ''
    const className = `pk ${black ? 'black' : 'white'} ${state}`
    const style = { left: `${x}%`, width: `${w}%` }
    const caption = mark?.label ?? (!black && (pitch % 12 === 0 || (names && (mark || !narrow))) ? noteName(pitch, lang) : null)
    const content = caption && <span className="pk-label">{caption}</span>
    if (!onPress) return <span key={pitch} className={className} style={style}>{content}</span>
    return (
      <button
        key={pitch}
        type="button"
        className={className}
        style={style}
        aria-label={`${noteName(pitch, lang)} ${Math.floor(pitch / 12) - 1}`}
        onPointerDown={(e) => {
          e.preventDefault()
          onPress(pitch)
        }}
        // Keyboards and screen readers click without a pointer, which reports detail 0.
        onClick={(e) => {
          if (e.detail === 0) onPress(pitch)
        }}
      >
        {content}
      </button>
    )
  }

  return (
    <div className={`piano-keys ${onPress ? 'live' : ''} ${narrow ? 'narrow' : ''}`} role={onPress ? 'group' : undefined} aria-label={onPress ? label : undefined} aria-hidden={onPress ? undefined : true}>
      {whites.map(renderKey)}
      {blacks.map(renderKey)}
    </div>
  )
}
