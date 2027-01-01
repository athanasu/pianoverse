import { describe, expect, it } from 'vitest'
import { chordTones } from '../i18n/music'
import { isBlack } from '../player/keyboard'
import { BASIC_CHORDS, DRILLS, LESSONS, songChordDrill } from './course'
import { chordsOf, press, remaining, startExercise } from './exercise'
import { chordFromSymbol, distinctChords } from './songChords'
import { ledgerLines, noteY } from './Staff'
import type { Step } from './types'

const playSteps = [...LESSONS, ...DRILLS, songChordDrill(BASIC_CHORDS)].flatMap((lesson) =>
  lesson.steps.filter((step): step is Extract<Step, { kind: 'play' }> => step.kind === 'play').map((step) => ({ name: `${lesson.id}: ${step.title.en}`, step })),
)

describe('course', () => {
  it('has unique lesson ids', () => {
    const ids = [...LESSONS, ...DRILLS].map((lesson) => lesson.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it.each(playSteps)('$name can be finished on the keys it shows', ({ step }) => {
    const tasks = typeof step.tasks === 'function' ? step.tasks(Math.random) : step.tasks
    const onScreen = (pitch: number) => step.ranges.some(([lo, hi]) => pitch >= lo && pitch <= hi)
    for (const [lo, hi] of step.ranges) expect(isBlack(lo) || isBlack(hi)).toBe(false)
    let state = startExercise(tasks)
    for (let guard = 0; !state.done && guard < 500; guard++) {
      const { match } = state.tasks[state.task]
      const note = remaining(state)[0]
      const [lo] = step.ranges[0]
      const pitch = match === 'class' ? lo + ((((note.pitch - lo) % 12) + 12) % 12) : note.pitch
      expect(onScreen(pitch)).toBe(true)
      state = press(state, pitch)
    }
    expect(state).toMatchObject({ done: true, mistakes: 0 })
  })

  it('only asks to read white keys, which the staff can draw', () => {
    for (const { step } of playSteps) {
      const tasks = typeof step.tasks === 'function' ? step.tasks(Math.random) : step.tasks
      for (const task of tasks) if (task.staff) expect(task.notes.some((n) => isBlack(n.pitch))).toBe(false)
    }
  })

  it('plays one hand at a time within reach', () => {
    for (const { step } of playSteps) {
      const tasks = typeof step.tasks === 'function' ? step.tasks(Math.random) : step.tasks
      for (const chord of tasks.flatMap((task) => chordsOf(task.notes))) {
        for (const hand of ['L', 'R']) {
          const pitches = chord.filter((n) => (n.hand ?? 'R') === hand).map((n) => n.pitch)
          if (pitches.length > 1) expect(Math.max(...pitches) - Math.min(...pitches)).toBeLessThanOrEqual(12)
        }
      }
    }
  })

  it('spells its basic chords correctly', () => {
    for (const { symbol, pitches } of BASIC_CHORDS) {
      const expected = chordTones(symbol.replace('m', ''), symbol.endsWith('m') ? 'min' : 'maj')
      expect(pitches.map((p) => p % 12).sort()).toEqual([...expected].sort())
    }
  })
})

describe('staff', () => {
  it('puts the landmark notes where a score does', () => {
    expect(noteY(64, 'treble')).toBe(80) // E4, bottom line
    expect(noteY(77, 'treble')).toBe(40) // F5, top line
    expect(ledgerLines(noteY(60, 'treble'))).toEqual([90]) // middle C, one line below
    expect(noteY(53, 'bass')).toBe(50) // F3, the line between the dots
    expect(ledgerLines(noteY(60, 'bass'))).toEqual([30]) // middle C, one line above
    expect(ledgerLines(noteY(62, 'treble'))).toEqual([])
  })
})

describe('song chords', () => {
  it('reads the symbols the engine writes', () => {
    expect(chordFromSymbol('F#m7/E')).toEqual({ symbol: 'F#m7', pitches: [66, 69, 73, 76] })
    expect(chordFromSymbol('Bb')).toEqual({ symbol: 'Bb', pitches: [70, 74, 77] })
    expect(chordFromSymbol('N')).toBeNull()
  })

  it('keeps each chord once, whatever its bass', () => {
    expect(distinctChords(['C', 'C/E', 'Am', 'N', 'C']).map((c) => c.symbol)).toEqual(['C', 'Am'])
  })
})
