import { pitchClassName } from '../i18n/music'
import type { Clef, LessonNote, Localized, Task } from './types'

export const text = (el: string, en: string): Localized => ({ el, en })

export const NATURALS = [0, 2, 4, 5, 7, 9, 11]

export const naturalsBetween = (lo: number, hi: number): number[] =>
  Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).filter((p) => NATURALS.includes(p % 12))

/** `count` picks from `pool`, never the same one twice in a row. */
export function pickSeries<T>(pool: T[], count: number, random: () => number): T[] {
  const out: T[] = []
  while (out.length < count) {
    const choices = pool.length > 1 ? pool.filter((item) => item !== out[out.length - 1]) : pool
    out.push(choices[Math.min(choices.length - 1, Math.floor(random() * choices.length))])
  }
  return out
}

const single = (pitch: number): LessonNote[] => [{ pitch, at: 0, beats: 1 }]

export const findTasks = (pool: number[], count: number) => (random: () => number): Task[] =>
  pickSeries(pool, count, random).map((pitch) => ({
    prompt: text(`Βρες το ${pitchClassName(pitch, 'el')}`, `Find ${pitchClassName(pitch, 'en')}`),
    notes: single(pitch),
    match: 'class',
  }))

export const readTasks = (clef: Clef, pool: number[], count: number) => (random: () => number): Task[] =>
  pickSeries(pool, count, random).map((pitch) => ({
    prompt: text('Ποια νότα είναι; Παίξε την', 'Which note is this? Play it'),
    notes: single(pitch),
    match: 'pitch',
    staff: clef,
  }))

/** Notes one after another: [pitch, beats, finger?]. */
export function line(notes: [pitch: number, beats: number, finger?: number][], hand: 'L' | 'R' = 'R', start = 0): LessonNote[] {
  let at = start
  return notes.map(([pitch, beats, finger]) => {
    const note: LessonNote = { pitch, at, beats, hand, finger }
    at += beats
    return note
  })
}

/** Keys pressed together. */
export const together = (pitches: number[], at: number, beats: number, hand: 'L' | 'R' = 'R', fingers?: number[]): LessonNote[] =>
  pitches.map((pitch, i) => ({ pitch, at, beats, hand, finger: fingers?.[i] }))

export interface NamedChord { symbol: string; pitches: number[] }

export const chordTasks = (chords: NamedChord[], count: number) => (random: () => number): Task[] =>
  pickSeries(chords, count, random).map(({ symbol, pitches }) => ({
    prompt: text(`Παίξε τη συγχορδία ${symbol}`, `Play the chord ${symbol}`),
    notes: together(pitches, 0, 2),
    match: 'class',
  }))
