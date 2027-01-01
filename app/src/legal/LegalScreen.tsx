import { Link } from 'react-router'
import { useLang, useMessages } from '../i18n/lang'
import { ChevronLeft } from '../ui/icons'
import { LangSwitch } from '../ui/LangSwitch'
import { legalDoc, type LegalPage } from './texts'

const PAGES: LegalPage[] = ['terms', 'privacy', 'refunds']

export function LegalScreen({ page }: { page: LegalPage }) {
  const m = useMessages()
  const lang = useLang((s) => s.lang)
  const doc = legalDoc(page, lang)
  return (
    <div className="library legal">
      <header className="learn-head">
        <Link to="/" className="icon-btn" aria-label={m.common.home}><ChevronLeft /></Link>
        <h1 className="learn-title">{m.legal[page]}</h1>
        <LangSwitch />
      </header>
      <p className="legal-updated">{m.legal.updated(doc.updated)}</p>
      <p className="legal-intro">{doc.intro}</p>
      {doc.sections.map((section) => (
        <section key={section.heading} className="legal-section">
          <h2>{section.heading}</h2>
          {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
        </section>
      ))}
      <nav className="legal-nav">
        {PAGES.filter((other) => other !== page).map((other) => <Link key={other} to={`/${other}`}>{m.legal[other]}</Link>)}
      </nav>
    </div>
  )
}
