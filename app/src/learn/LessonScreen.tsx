import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { useLang, useMessages } from '../i18n/lang'
import { loadIndex } from '../song/loader'
import { Check, Close } from '../ui/icons'
import { findLesson, LESSONS, songChordDrill, SONG_CHORD_DRILL_ID } from './course'
import { PlayStep } from './PlayStep'
import { useProgress } from './progress'
import { ReadStep } from './ReadStep'
import { distinctChords } from './songChords'
import { TapStep } from './TapStep'
import type { Lesson } from './types'
import { usePianoSound } from './usePianoSound'

function Finished({ lesson, onRepeat }: { lesson: Lesson; onRepeat: () => void }) {
  const m = useMessages()
  const lang = useLang((s) => s.lang)
  const index = LESSONS.findIndex((candidate) => candidate.id === lesson.id)
  const next = index >= 0 ? LESSONS[index + 1] : undefined
  return (
    <div className="lesson-finished">
      <span className="finished-mark"><Check /></span>
      <h2 className="step-title">{index >= 0 ? m.learn.lessonDone : m.learn.drillDone}</h2>
      <p className="step-intro">{lesson.title[lang]}</p>
      <div className="cta-bar">
        {next ? <Link className="cta" to={`/learn/${next.id}`}>{m.learn.next(next.title[lang])}</Link> : <button type="button" className="cta" onClick={onRepeat}>{m.learn.again}</button>}
        <Link className="ghost-cta" to="/learn">{m.learn.allLessons}</Link>
      </div>
    </div>
  )
}

export function LessonView({ lesson }: { lesson: Lesson }) {
  const m = useMessages()
  const lang = useLang((s) => s.lang)
  const complete = useProgress((s) => s.complete)
  const sound = usePianoSound()
  const [index, setIndex] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const [stepDone, setStepDone] = useState(false)
  const step = lesson.steps[index]
  const finished = index >= lesson.steps.length
  const waiting = !finished && step.kind !== 'read' && !stepDone

  const onDone = useCallback(() => setStepDone(true), [])
  const goTo = (target: number) => {
    sound.stop()
    setStepDone(false)
    setIndex(target)
    if (target >= lesson.steps.length && LESSONS.includes(lesson)) complete(lesson.id)
    window.scrollTo?.(0, 0)
  }
  const repeat = () => {
    setAttempt((n) => n + 1)
    goTo(0)
  }

  return (
    <div className="screen lesson">
      <header className="lesson-head">
        <Link to="/learn" className="icon-btn" aria-label={m.common.close}><Close /></Link>
        <div className="lesson-steps" role="progressbar" aria-label={lesson.title[lang]} aria-valuemin={0} aria-valuemax={lesson.steps.length} aria-valuenow={index}>
          {lesson.steps.map((_, i) => <span key={i} className={i < index ? 'done' : i === index ? 'now' : ''} />)}
        </div>
      </header>
      {sound.failed && <p className="lib-note" role="status">{m.player.pianoFailed}</p>}
      {finished ? (
        <Finished lesson={lesson} onRepeat={repeat} />
      ) : (
        <>
          <main key={`${attempt}-${index}`} className="lesson-step">
            {step.kind === 'read' && <ReadStep step={step} sound={sound} />}
            {step.kind === 'play' && <PlayStep step={step} sound={sound} onDone={onDone} />}
            {step.kind === 'tap' && <TapStep step={step} sound={sound} onDone={onDone} />}
          </main>
          <div className="cta-bar">
            <button type="button" className={waiting ? 'ghost-cta' : 'cta'} onClick={() => goTo(index + 1)}>{waiting ? m.learn.skip : m.learn.continue}</button>
          </div>
        </>
      )}
    </div>
  )
}

/** Built from the chords of the songs in the library, so it waits for them. */
function SongChordDrill() {
  const [lesson, setLesson] = useState<Lesson | 'loading' | 'empty'>('loading')
  useEffect(() => {
    let alive = true
    loadIndex().then(
      (songs) => {
        const chords = distinctChords(songs.flatMap((song) => song.chords))
        if (alive) setLesson(chords.length > 0 ? songChordDrill(chords) : 'empty')
      },
      () => alive && setLesson('empty'),
    )
    return () => {
      alive = false
    }
  }, [])
  if (lesson === 'loading') return <div className="screen" aria-busy="true" />
  if (lesson === 'empty') return <Navigate to="/learn/drill-chords" replace />
  return <LessonView lesson={lesson} />
}

export function LessonScreen() {
  const { lessonId } = useParams()
  if (lessonId === SONG_CHORD_DRILL_ID) return <SongChordDrill />
  const lesson = findLesson(lessonId)
  // The key starts the next lesson from its first step.
  return lesson ? <LessonView key={lesson.id} lesson={lesson} /> : <Navigate to="/learn" replace />
}
