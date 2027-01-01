import { Link } from 'react-router'
import { useLang, useMessages } from '../i18n/lang'
import { Check, ChevronLeft } from '../ui/icons'
import { DRILLS, LESSONS, songChordDrillCard, UNITS } from './course'
import { useProgress } from './progress'
import type { Lesson } from './types'

export function LearnScreen() {
  const m = useMessages()
  const lang = useLang((s) => s.lang)
  const done = useProgress((s) => s.done)
  const next = LESSONS.find((lesson) => !done.includes(lesson.id))
  const doneCount = LESSONS.filter((lesson) => done.includes(lesson.id)).length

  const lessonRow = (lesson: Lesson) => {
    const isDone = done.includes(lesson.id)
    const isNext = lesson === next
    return (
      <li key={lesson.id}>
        <Link to={`/learn/${lesson.id}`} className={`lesson-row ${isDone ? 'done' : ''} ${isNext ? 'next' : ''}`}>
          <span className="lesson-badge">{isDone ? <><Check /><span className="sr-only">{m.learn.completed}</span></> : LESSONS.indexOf(lesson) + 1}</span>
          <span className="lesson-body">
            <span className="lesson-title">{lesson.title[lang]}</span>
            <span className="lesson-summary">{lesson.summary[lang]}</span>
          </span>
          <span className="lesson-time">{m.learn.minutes(lesson.minutes)}</span>
        </Link>
      </li>
    )
  }

  return (
    <div className="library learn">
      <header className="learn-head">
        <Link to="/" className="icon-btn" aria-label={m.common.back}><ChevronLeft /></Link>
        <h1 className="learn-title">{m.learn.title}</h1>
      </header>
      <section className="learn-hero">
        <div className="learn-count">
          <svg className="learn-ring" viewBox="0 0 36 36" aria-hidden="true">
            <circle cx="18" cy="18" r="16" />
            {doneCount > 0 && <circle className="on" cx="18" cy="18" r="16" pathLength={LESSONS.length} strokeDasharray={`${doneCount} ${LESSONS.length}`} />}
          </svg>
          <b>{doneCount}</b><span>/ {LESSONS.length}</span>
        </div>
        <div className="learn-hero-body">
          <p>{next ? (doneCount === 0 ? m.learn.welcome : m.learn.nextUp) : m.learn.allDone}</p>
          {next && <Link className="add-btn primary" to={`/learn/${next.id}`}>{next.title[lang]}</Link>}
        </div>
      </section>
      <h2 className="section-label">{m.learn.daily}</h2>
      <ul className="drills">
        {[...DRILLS, songChordDrillCard].map((drill) => (
          <li key={drill.id}>
            <Link to={`/learn/${drill.id}`} className="drill-card">
              <span className="lesson-title">{drill.title[lang]}</span>
              <span className="lesson-summary">{drill.summary[lang]}</span>
            </Link>
          </li>
        ))}
      </ul>
      {UNITS.map((unit) => (
        <section key={unit.id}>
          <div className="unit-head">
            <h2 className="section-label">{unit.title[lang]}</h2>
            <span className="unit-count">{unit.lessons.filter((lesson) => done.includes(lesson.id)).length}/{unit.lessons.length}</span>
          </div>
          <ol className="lesson-list">{unit.lessons.map(lessonRow)}</ol>
        </section>
      ))}
    </div>
  )
}
