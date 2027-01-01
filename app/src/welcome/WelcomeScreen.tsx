import { useMemo } from 'react'
import { Link } from 'react-router'
import { getApi } from '../api/client'
import { PlanCards } from '../billing/PlanCards'
import { usePlans } from '../billing/usePlans'
import { useMessages } from '../i18n/lang'
import { publisher } from '../legal/texts'
import { Logo } from '../ui/Brand'
import { Check, ChevronRight, Keys, Mic, PlayIcon } from '../ui/icons'
import { LangSwitch } from '../ui/LangSwitch'
import { DEMO_ID } from '../song/loader'
import { HeroStage } from './HeroStage'

const DEFAULT_FREE_SONGS = 2
const STEP_ICONS = [<Mic key="mic" />, <Keys key="keys" />, <PlayIcon key="play" />]

export function WelcomeScreen() {
  const m = useMessages()
  const api = useMemo(() => getApi(), [])
  const catalog = usePlans(api)
  const freeSongs = catalog.freeSongs ?? DEFAULT_FREE_SONGS
  const who = publisher()

  return (
    <div className="welcome">
      <header className="welcome-nav">
        <Logo />
        <span className="wordmark">Pianoverse</span>
        <LangSwitch />
        <Link to="/signin" className="pill-btn nav-signin">{m.welcome.signIn}</Link>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <h1 className="hero-title">
            <span>{m.welcome.headline[0]}</span> <span className="accent">{m.welcome.headline[1]}</span>
          </h1>
          <p className="hero-lead">{m.welcome.lead}</p>
          <div className="hero-actions">
            <Link to="/signin" className="add-btn primary">{m.welcome.start}</Link>
            <Link to={`/song/${DEMO_ID}`} className="add-btn"><PlayIcon />{m.welcome.demo}</Link>
          </div>
          <p className="hero-note">{m.welcome.freeNote(freeSongs)}</p>
        </div>
        <HeroStage />
      </section>

      <section className="welcome-section" aria-labelledby="how-title">
        <h2 id="how-title" className="welcome-h2">{m.welcome.howTitle}</h2>
        <ol className="how-steps">
          {m.welcome.steps.map((step, i) => (
            <li key={step.title} className="how-step">
              <span className={`how-icon s${i + 1}`} aria-hidden="true">{STEP_ICONS[i]}</span>
              <span className="how-num" aria-hidden="true">{i + 1}</span>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
        <Link to="/learn" className="learn-card welcome-learn">
          <span className="learn-keys" aria-hidden="true"><i /><i /><i /><i /><i /></span>
          <span className="song-body">
            <span className="learn-card-title">{m.welcome.learnTitle}</span>
            <span className="learn-card-text">{m.welcome.learnText}</span>
          </span>
          <ChevronRight />
        </Link>
      </section>

      <section className="welcome-section" aria-labelledby="pricing-title">
        <h2 id="pricing-title" className="welcome-h2">{m.welcome.pricingTitle}</h2>
        <p className="welcome-sub">{m.welcome.pricingText}</p>
        <div className="pricing">
          <article className="plan-card free" aria-label={m.welcome.freeName}>
            <h3 className="plan-name">{m.welcome.freeName}</h3>
            <p className="plan-price"><b>{m.welcome.freePrice}</b></p>
            <ul className="plan-points">
              {m.welcome.freePoints(freeSongs).map((point) => <li key={point}><Check />{point}</li>)}
            </ul>
          </article>
          <PlanCards plans={catalog.plans} mode="showcase" />
        </div>
        <div className="pricing-cta">
          <Link to="/signin" className="add-btn primary">{m.welcome.start}</Link>
          <p className="hero-note">{m.welcome.freeNote(freeSongs)}</p>
        </div>
        {catalog.plans.length > 0 && <p className="shop-legal">{m.plans.paddle}</p>}
      </section>

      <footer className="welcome-footer">
        <nav>
          <Link to="/terms">{m.legal.terms}</Link>
          <Link to="/privacy">{m.legal.privacy}</Link>
          <Link to="/refunds">{m.legal.refunds}</Link>
          <a href={`mailto:${who.email}`}>{m.welcome.contact}: {who.email}</a>
        </nav>
        <p>© {new Date().getFullYear()} {who.name}</p>
      </footer>
    </div>
  )
}
