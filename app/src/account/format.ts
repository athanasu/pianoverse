import type { Lang } from '../i18n/messages'

/** "1 Φεβρουαρίου 2027" / "1 February 2027"; an unreadable date is shown as it came. */
export function formatDate(iso: string, lang: Lang): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat(lang === 'el' ? 'el-GR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(date)
}
