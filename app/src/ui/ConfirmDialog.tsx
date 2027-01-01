import { useEffect, useId, type ReactNode } from 'react'
import { useMessages } from '../i18n/lang'

interface Props {
  title: string
  text: string
  confirmLabel: string
  busy?: boolean
  confirmDisabled?: boolean
  error?: string | null
  onConfirm: () => void
  onCancel: () => void
  children?: ReactNode
}

/** A modal question before something that cannot be undone. Escape and the backdrop cancel. */
export function ConfirmDialog({ title, text, confirmLabel, busy = false, confirmDisabled = false, error, onConfirm, onCancel, children }: Props) {
  const m = useMessages()
  const titleId = useId()
  const textId = useId()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onCancel])

  return (
    <div className="dialog-backdrop" onClick={(e) => e.target === e.currentTarget && !busy && onCancel()}>
      <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={textId}>
        <h2 id={titleId} className="dialog-title">{title}</h2>
        <p id={textId} className="dialog-text">{text}</p>
        {children}
        {error && <p className="dialog-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="pill-btn" autoFocus disabled={busy} onClick={onCancel}>{m.common.cancel}</button>
          <button type="button" className="pill-btn danger" disabled={busy || confirmDisabled} onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  )
}
