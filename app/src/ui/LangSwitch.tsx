import { useLang, useMessages } from '../i18n/lang'

export function LangSwitch() {
  const m = useMessages()
  const lang = useLang((s) => s.lang)
  const setLang = useLang((s) => s.setLang)
  return (
    <div className="segmented small" role="group" aria-label={m.library.language}>
      <button type="button" aria-pressed={lang === 'el'} onClick={() => setLang('el')}>{m.common.langLabels.el}</button>
      <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>{m.common.langLabels.en}</button>
    </div>
  )
}
