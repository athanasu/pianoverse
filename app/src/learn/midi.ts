import { useCallback, useEffect, useRef, useState } from 'react'

export type MidiStatus = 'unsupported' | 'off' | 'on' | 'no_device' | 'denied'

/** The pitch of a MIDI "key pressed" message, or null for anything else. */
export function pressedPitch(data: ArrayLike<number> | null | undefined): number | null {
  if (!data || data.length < 3) return null
  const isNoteOn = (data[0] & 0xf0) === 0x90
  // Many keyboards report a released key as a press with velocity 0.
  return isNoteOn && data[2] > 0 ? data[1] : null
}

/** Lets a digital piano plugged in by USB answer the exercises. */
export function useMidi(onPress: (pitch: number) => void) {
  const supported = typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator
  const [status, setStatus] = useState<MidiStatus>(supported ? 'off' : 'unsupported')
  const access = useRef<MIDIAccess | null>(null)
  const handler = useRef(onPress)
  handler.current = onPress

  const listen = useCallback((midi: MIDIAccess) => {
    const inputs = [...midi.inputs.values()].filter((input) => input.state === 'connected')
    for (const input of inputs) {
      input.onmidimessage = (e) => {
        const pitch = pressedPitch(e.data)
        if (pitch !== null) handler.current(pitch)
      }
    }
    setStatus(inputs.length > 0 ? 'on' : 'no_device')
  }, [])

  const connect = useCallback(async () => {
    try {
      const midi = await navigator.requestMIDIAccess()
      access.current = midi
      midi.onstatechange = () => listen(midi)
      listen(midi)
    } catch {
      setStatus('denied')
    }
  }, [listen])

  useEffect(
    () => () => {
      const midi = access.current
      if (!midi) return
      midi.onstatechange = null
      for (const input of midi.inputs.values()) input.onmidimessage = null
    },
    [],
  )

  return { status, connect }
}
