import type { Lang } from '../i18n/messages'
import type { Hand } from '../song/types'

export type Localized = Record<Lang, string>
export type Clef = 'treble' | 'bass'

/** A note in an exercise. Times are in beats; notes that share `at` are pressed together. */
export interface LessonNote {
  pitch: number
  at: number
  beats: number
  hand?: Hand
  finger?: number
}

export interface KeyMark {
  pitch: number
  hand?: Hand
  /** Printed on the key in place of the note name, such as a finger number. */
  label?: string
}

export type Figure =
  | { type: 'keys'; range: [number, number]; marks: KeyMark[]; names?: boolean }
  | { type: 'staff'; clef: Clef; pitches: number[]; names?: boolean }
  | { type: 'rhythm'; values: { beats: number; count: Localized }[] }

export interface Task {
  prompt: Localized
  notes: LessonNote[]
  /** 'class' accepts the note in any octave. */
  match: 'pitch' | 'class'
  /** Show the target on a staff instead of naming it. */
  staff?: Clef
}

export type Step =
  | { kind: 'read'; title: Localized; body: Localized[]; figure?: Figure; listen?: LessonNote[]; bpm?: number }
  | {
      kind: 'play'
      title: Localized
      intro: Localized
      ranges: [number, number][]
      /** Light the next key from the start; otherwise only after repeated mistakes. */
      guided?: boolean
      bpm?: number
      tasks: Task[] | ((random: () => number) => Task[])
    }
  | { kind: 'tap'; title: Localized; intro: Localized; bpm: number; onsets: number[]; beats: number }

export interface Lesson {
  id: string
  title: Localized
  summary: Localized
  minutes: number
  steps: Step[]
}

export interface Unit {
  id: string
  title: Localized
  lessons: Lesson[]
}
