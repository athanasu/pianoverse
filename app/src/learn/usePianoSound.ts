import { useCallback, useEffect, useRef, useState } from 'react'
import { AUDIO_LATENCY, createSampler, midiToToneName, unlockAudio, type SamplerLike } from '../audio/piano'
import type { LessonNote } from './types'

const DEFAULT_BPM = 96
const KEY_SEC = 1.2

/** The piano of a lesson: single keys, whole examples, and which keys are sounding for the picture. */
export function usePianoSound() {
  const sampler = useRef<SamplerLike | null>(null)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const [failed, setFailed] = useState(false)
  const [sounding, setSounding] = useState<LessonNote[]>([])
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    let alive = true
    createSampler().then(
      (loaded) => {
        if (alive) sampler.current = loaded
        else loaded.dispose()
      },
      () => alive && setFailed(true),
    )
    return () => {
      alive = false
      timers.current.forEach(clearTimeout)
      sampler.current?.dispose()
      sampler.current = null
    }
  }, [])

  const stop = useCallback(() => {
    timers.current.forEach(clearTimeout)
    timers.current = []
    sampler.current?.releaseAll()
    setSounding([])
    setPlaying(false)
  }, [])

  const playKey = useCallback((pitch: number, seconds = KEY_SEC, velocity = 0.7) => {
    unlockAudio()
    const piano = sampler.current
    piano?.trigger(midiToToneName(pitch), seconds, piano.now(), velocity)
  }, [])

  const playNotes = useCallback(
    (notes: LessonNote[], bpm = DEFAULT_BPM) => {
      stop()
      unlockAudio()
      const beat = 60 / bpm
      const after = (beats: number, run: () => void) => timers.current.push(setTimeout(run, beats * beat * 1000))
      setPlaying(true)
      for (const note of notes) {
        // Triggered one by one rather than scheduled ahead, so that stop() silences the rest.
        after(note.at, () => {
          const piano = sampler.current
          piano?.trigger(midiToToneName(note.pitch), note.beats * beat, piano.now() + AUDIO_LATENCY, note.hand === 'L' ? 0.55 : 0.7)
          setSounding((now) => [...now, note])
        })
        after(note.at + note.beats * 0.92, () => setSounding((now) => now.filter((n) => n !== note)))
      }
      after(Math.max(...notes.map((n) => n.at + n.beats)), () => setPlaying(false))
    },
    [stop],
  )

  return { playKey, playNotes, stop, playing, sounding, failed }
}

export type PianoSound = ReturnType<typeof usePianoSound>
