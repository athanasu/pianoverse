import { create } from 'zustand'

export const PROGRESS_KEY = 'pianoverse.lessons'

function load(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

interface ProgressState {
  done: string[]
  complete: (lessonId: string) => void
}

export const useProgress = create<ProgressState>((set, get) => ({
  done: load(),
  complete: (lessonId) => {
    if (get().done.includes(lessonId)) return
    const done = [...get().done, lessonId]
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(done))
    } catch {
      // storage blocked: progress lasts for this session only
    }
    set({ done })
  },
}))
