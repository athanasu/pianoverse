import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useLang } from '../i18n/lang'
import { LearnScreen } from './LearnScreen'
import { LessonScreen } from './LessonScreen'
import { pressedPitch } from './midi'
import { PROGRESS_KEY, useProgress } from './progress'

const trigger = vi.fn()
vi.mock('../audio/piano', async (original) => ({
  ...(await original<typeof import('../audio/piano')>()),
  createSampler: async () => ({ trigger, releaseAll: vi.fn(), now: () => 0, dispose: vi.fn() }),
  unlockAudio: vi.fn(),
}))

async function open(path: string) {
  await act(async () => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/learn" element={<LearnScreen />} />
          <Route path="/learn/:lessonId" element={<LessonScreen />} />
        </Routes>
      </MemoryRouter>,
    )
  })
}
const key = (name: string) => screen.getByRole('button', { name })
const hit = (name: string) => fireEvent.pointerDown(key(name))

beforeEach(() => {
  localStorage.clear()
  trigger.mockClear()
  useProgress.setState({ done: [] })
  useLang.setState({ lang: 'en' })
  vi.stubGlobal('scrollTo', vi.fn())
})

describe('learning', () => {
  it('opens the next lesson from the course, and explains before it asks', async () => {
    await open('/learn')
    await userEvent.click(screen.getAllByRole('link', { name: /Find C/ })[0])
    expect(screen.getByRole('heading', { name: 'The black keys are your map' })).toBeVisible()
    await userEvent.click(key('Continue'))
    expect(screen.getByRole('status')).toHaveTextContent('Play the lower C')
    expect(key('Skip')).toBeVisible()
  })

  it('answers right and wrong keys, then lets you continue', async () => {
    await open('/learn/find-c')
    await userEvent.click(key('Continue'))
    hit('D 4')
    expect(key('D 4')).toHaveClass('wrong')
    hit('D 4')
    expect(key('C 4')).toHaveClass('mark')
    hit('C 4')
    expect(trigger).toHaveBeenCalledWith('C4', expect.any(Number), expect.any(Number), expect.any(Number))
    hit('C 5')
    expect(screen.getByRole('status')).toHaveTextContent('Got it, with 2 mistakes.')
    expect(key('Continue')).toBeVisible()
  })

  it('can be played from the computer keyboard', async () => {
    await open('/learn/find-c')
    await userEvent.click(key('Continue'))
    key('C 4').focus()
    await userEvent.keyboard('{Enter}')
    expect(screen.getByRole('status')).toHaveTextContent('Play the higher C')
  })

  it('remembers a finished lesson and offers the next one', async () => {
    await open('/learn/routine')
    await userEvent.click(key('Continue'))
    await userEvent.click(key('Continue'))
    expect(screen.getByRole('heading', { name: 'Lesson complete' })).toBeVisible()
    expect(JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? '[]')).toEqual(['routine'])
    await userEvent.click(screen.getByRole('link', { name: 'All lessons' }))
    expect(screen.getByRole('link', { name: /Completed.*Your routine/ })).toBeVisible()
  })

  it('does not count a drill as a lesson', async () => {
    await open('/learn/drill-chords')
    await userEvent.click(key('Skip'))
    expect(screen.getByRole('heading', { name: 'Well done' })).toBeVisible()
    expect(useProgress.getState().done).toEqual([])
  })

  it('sends an unknown lesson back to the course', async () => {
    await open('/learn/nope')
    expect(screen.getByRole('heading', { name: 'Learn piano' })).toBeVisible()
  })

  it('scores a tapped rhythm against the clicks', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
    try {
      await open('/learn/rhythm')
      fireEvent.click(key('Continue'))
      fireEvent.click(key('Start'))
      const beat = 60_000 / 76
      act(() => void vi.advanceTimersByTime(4 * beat))
      for (let i = 0; i < 8; i++) {
        fireEvent.pointerDown(key('Tap'))
        act(() => void vi.advanceTimersByTime(beat))
      }
      act(() => void vi.advanceTimersByTime(500))
      expect(screen.getByRole('status')).toHaveTextContent('Steady rhythm!')
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('pressedPitch', () => {
  it('hears key presses on any channel and nothing else', () => {
    expect(pressedPitch([0x90, 60, 80])).toBe(60)
    expect(pressedPitch([0x93, 61, 1])).toBe(61)
    expect(pressedPitch([0x90, 60, 0])).toBeNull()
    expect(pressedPitch([0x80, 60, 80])).toBeNull()
    expect(pressedPitch(null)).toBeNull()
  })
})
