import type { LessonNote, Task } from './types'

/** The notes of a task grouped into what is pressed together, in order. */
export function chordsOf(notes: LessonNote[]): LessonNote[][] {
  const times = [...new Set(notes.map((n) => n.at))].sort((a, b) => a - b)
  return times.map((at) => notes.filter((n) => n.at === at))
}

export interface ExerciseState {
  tasks: Task[]
  task: number
  /** Index into chordsOf(current task). */
  position: number
  /** Notes of the current chord already pressed. */
  held: number[]
  /** Mistakes since the last correct key. */
  misses: number
  mistakes: number
  done: boolean
}

export const startExercise = (tasks: Task[]): ExerciseState => ({
  tasks, task: 0, position: 0, held: [], misses: 0, mistakes: 0, done: tasks.length === 0,
})

const same = (task: Task, a: number, b: number) => (task.match === 'class' ? (a - b) % 12 === 0 : a === b)

export function remaining(s: ExerciseState): LessonNote[] {
  const task = s.tasks[s.task]
  if (!task || s.done) return []
  return (chordsOf(task.notes)[s.position] ?? []).filter((n) => !s.held.some((p) => same(task, p, n.pitch)))
}

export function press(s: ExerciseState, pitch: number): ExerciseState {
  const task = s.tasks[s.task]
  if (!task || s.done) return s
  // A key of the chord pressed again is neither progress nor a mistake.
  if (s.held.some((p) => same(task, p, pitch))) return s
  if (!remaining(s).some((n) => same(task, n.pitch, pitch))) {
    return { ...s, misses: s.misses + 1, mistakes: s.mistakes + 1 }
  }
  const next = { ...s, held: [...s.held, pitch], misses: 0 }
  if (remaining(next).length > 0) return next
  if (s.position + 1 < chordsOf(task.notes).length) return { ...next, position: s.position + 1, held: [] }
  if (s.task + 1 < s.tasks.length) return { ...next, task: s.task + 1, position: 0, held: [] }
  return { ...next, done: true }
}

export const TAP_WINDOW_SEC = 0.16

/** Pairs each expected tap with the closest unused tap inside the window; the rest are missed. */
export function scoreTaps(expected: number[], taps: number[], window = TAP_WINDOW_SEC): { hits: boolean[]; extra: number } {
  const free = new Set(taps.keys())
  const hits = expected.map((t) => {
    let best = -1
    for (const i of free) if (Math.abs(taps[i] - t) <= window && (best < 0 || Math.abs(taps[i] - t) < Math.abs(taps[best] - t))) best = i
    return best >= 0 && free.delete(best)
  })
  return { hits, extra: free.size }
}
