import { describe, expect, it } from 'vitest'
import { press, remaining, scoreTaps, startExercise } from './exercise'
import { line, text, together } from './generate'
import type { LessonNote, Task } from './types'

const task = (notes: LessonNote[], match: Task['match'] = 'pitch'): Task => ({ prompt: text('', ''), notes, match })
const pitches = (s: ReturnType<typeof startExercise>) => remaining(s).map((n) => n.pitch)

describe('press', () => {
  it('walks through a tune note by note and finishes', () => {
    let s = startExercise([task(line([[60, 1], [62, 1], [62, 1]]))])
    s = press(s, 60)
    expect(pitches(s)).toEqual([62])
    s = press(press(s, 62), 62)
    expect(s.done).toBe(true)
    expect(s.mistakes).toBe(0)
  })

  it('takes the notes of a chord in any order and ignores a repeated one', () => {
    let s = startExercise([task(together([60, 64, 67], 0, 1))])
    s = press(press(press(s, 67), 60), 60)
    expect(s.mistakes).toBe(0)
    expect(pitches(s)).toEqual([64])
    expect(press(s, 64).done).toBe(true)
  })

  it('counts wrong keys, and the run of misses resets on a right one', () => {
    let s = startExercise([task(line([[60, 1], [62, 1]]))])
    s = press(press(s, 61), 65)
    expect(s).toMatchObject({ misses: 2, mistakes: 2 })
    expect(press(s, 60)).toMatchObject({ misses: 0, mistakes: 2 })
  })

  it('accepts any octave only when the task says so', () => {
    expect(press(startExercise([task(line([[60, 1]]), 'class')]), 48).done).toBe(true)
    expect(press(startExercise([task(line([[60, 1]]))]), 72).done).toBe(false)
  })

  it('moves on to the next task with a clean hand', () => {
    const s = press(startExercise([task(line([[60, 1]])), task(line([[60, 1]]))]), 60)
    expect(s).toMatchObject({ task: 1, position: 0, held: [], done: false })
  })
})

describe('scoreTaps', () => {
  it('matches each expected beat to one tap near it', () => {
    expect(scoreTaps([0, 1, 2], [0.05, 0.9, 2.4])).toEqual({ hits: [true, true, false], extra: 1 })
  })

  it('does not let one tap answer two beats', () => {
    expect(scoreTaps([0, 0.2], [0.1]).hits).toEqual([true, false])
  })
})
