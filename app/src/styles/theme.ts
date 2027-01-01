// Colour carries one meaning in this app: blue is the left hand, orange the right.
// Everything else (buttons, selection, progress) is neutral: dark surfaces and ivory "ink", like the keys.
export const THEME = {
  bg: '#0B0D12',
  surface: '#181C25',
  surface2: '#12151C',
  roll: '#0E1016',
  line: '#262B36',
  lineSoft: '#181C24',
  lineStrong: '#363D4C',
  chip: '#1F242E',
  controlOn: '#2A303D',
  text: '#F2F3F6',
  muted: '#9BA2B2',
  textSoft: '#CBD0DA',
  ink: '#F3EFE7',
  inkHover: '#FFFFFF',
  onInk: '#14161C',
  success: '#7FD6A4',
  successInk: '#0C2B1A',
  danger: '#FF6B6B',
  dangerInk: '#3A0505',
  warn: '#F3C677',
  rec: '#FF5A5F',
  track: '#232833',
  idle: '#3B4252',
  left: '#5596FF',
  leftHi: '#8CB8FF',
  leftGlow: 'rgba(85,150,255,0.6)',
  leftInk: '#081633',
  right: '#FFA94D',
  rightHi: '#FFC98F',
  rightGlow: 'rgba(255,169,77,0.6)',
  rightInk: '#3A2105',
  keyWhite: '#F1EEE8',
  keyEdge: '#A9A499',
  keyBlack: '#14161C',
  keyLabel: '#7A7668',
  keyName: '#3A372F',
  lane: 'rgba(255,255,255,0.035)',
  beat: 'rgba(255,255,255,0.06)',
  bar: 'rgba(255,255,255,0.13)',
  hit: '#FFFFFF',
  hitGlow: 'rgba(255,255,255,0.55)',
  fontBody: "'Manrope Variable', system-ui, sans-serif",
  fontDisplay: "'Manrope Variable', system-ui, sans-serif",
  fontMono: "'JetBrains Mono Variable', ui-monospace, monospace",
} as const

const kebab = (key: string) => key.replace(/[A-Z0-9]/g, (m) => `-${m.toLowerCase()}`)

export function applyTheme(root: HTMLElement = document.documentElement): void {
  for (const [key, value] of Object.entries(THEME)) root.style.setProperty(`--${kebab(key)}`, value)
}
