import { chordTones, pcOf } from '../i18n/music'
import type { NamedChord } from './generate'

const SYMBOL = /^([A-G][#b]?)(maj7|m7|m|7|sus2|sus4|dim|aug)?(?:\/[A-G][#b]?)?$/
const QUALITY: Record<string, string> = { m: 'min' }

/** A chord symbol from a song ("F#m7/E") as keys to press above middle C; null if it is not one we know. */
export function chordFromSymbol(symbol: string): NamedChord | null {
  const match = SYMBOL.exec(symbol)
  if (!match) return null
  const [, root, suffix = 'maj'] = match
  const lowest = 60 + pcOf(root)
  const tones = chordTones(root, QUALITY[suffix] ?? suffix)
  return { symbol: root + (suffix === 'maj' ? '' : suffix), pitches: tones.map((pc) => lowest + ((pc - pcOf(root) + 12) % 12)) }
}

export function distinctChords(symbols: string[]): NamedChord[] {
  const bySymbol = new Map<string, NamedChord>()
  for (const symbol of symbols) {
    const chord = chordFromSymbol(symbol)
    if (chord) bySymbol.set(chord.symbol, chord)
  }
  return [...bySymbol.values()]
}
