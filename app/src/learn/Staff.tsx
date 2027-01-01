import { useLang } from '../i18n/lang'
import { noteName } from '../i18n/music'
import { BASS_CLEF, TREBLE_CLEF } from './clefs'
import { NATURALS } from './generate'
import type { Clef } from './types'

const SPACE = 10
const TOP = 40
const BOTTOM = TOP + 4 * SPACE
// The note on the bottom line: E4 in the treble clef, G2 in the bass clef.
const BOTTOM_LINE: Record<Clef, number> = { treble: 64, bass: 43 }

/** Position on the white keys: one more for every line or space up the staff. */
const staffStep = (pitch: number) => Math.floor(pitch / 12) * 7 + NATURALS.indexOf(pitch % 12)

/** Height of a natural note on the staff, in drawing units (down is larger). */
export const noteY = (pitch: number, clef: Clef) => BOTTOM - (staffStep(pitch) - staffStep(BOTTOM_LINE[clef])) * (SPACE / 2)

export function ledgerLines(y: number): number[] {
  const lines: number[] = []
  for (let line = BOTTOM + SPACE; line <= y; line += SPACE) lines.push(line)
  for (let line = TOP - SPACE; line >= y; line -= SPACE) lines.push(line)
  return lines
}

export function Staff({ clef, pitches, names = false }: { clef: Clef; pitches: number[]; names?: boolean }) {
  const lang = useLang((s) => s.lang)
  const gap = 34
  const first = 74
  const width = Math.max(180, first + (pitches.length - 1) * gap + 40)
  return (
    <svg className={`staff ${clef}`} viewBox={`0 0 ${width} 132`} aria-hidden="true" style={{ maxWidth: width * 2.1 }}>
      {[0, 1, 2, 3, 4].map((i) => <line key={i} className="staff-line" x1={4} x2={width - 4} y1={TOP + i * SPACE} y2={TOP + i * SPACE} />)}
      <path className="staff-ink" transform={`translate(12 ${clef === 'treble' ? TOP + 3 * SPACE : TOP + SPACE})`} d={clef === 'treble' ? TREBLE_CLEF : BASS_CLEF} />
      {pitches.map((pitch, i) => {
        const x = pitches.length === 1 ? (first + width - 30) / 2 : first + i * gap
        const y = noteY(pitch, clef)
        const stemUp = y > TOP + 2 * SPACE
        return (
          <g key={`${pitch}-${i}`}>
            {ledgerLines(y).map((line) => <line key={line} className="staff-line" x1={x - 11} x2={x + 11} y1={line} y2={line} />)}
            <ellipse className="staff-note" cx={x} cy={y} rx={6.4} ry={4.6} transform={`rotate(-20 ${x} ${y})`} />
            <line className="staff-stem" x1={stemUp ? x + 5.9 : x - 5.9} x2={stemUp ? x + 5.9 : x - 5.9} y1={stemUp ? y - 1.5 : y + 1.5} y2={stemUp ? y - 32 : y + 32} />
            {names && <text className="staff-name" x={x} y={126} textAnchor="middle">{noteName(pitch, lang)}</text>}
          </g>
        )
      })}
    </svg>
  )
}
