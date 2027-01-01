const base = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }

export const ChevronLeft = () => <svg {...base}><path d="M15 18l-6-6 6-6" /></svg>
export const ChevronRight = () => <svg {...base} width={20} height={20}><path d="M9 6l6 6-6 6" /></svg>
export const Keys = () => <svg {...base} strokeWidth={1.8}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M8 5v8M12 5v14M16 5v8" /></svg>
const HAND = 'M9 12V5.5a1.5 1.5 0 0 1 3 0V11M12 5a1.5 1.5 0 0 1 3 0v6M15 6.5a1.5 1.5 0 0 1 3 0V12M18 8.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-2.5a6 6 0 0 1-5-2.7L4.3 13.4a1.5 1.5 0 0 1 2.5-1.7L9 14.5'
/** Hands as you see your own on the keys: the thumb of the right hand points left. */
export const RightHand = () => <svg {...base} width={20} height={20} strokeWidth={1.8}><path d={HAND} /></svg>
export const LeftHand = () => <svg {...base} width={20} height={20} strokeWidth={1.8}><path d={HAND} transform="matrix(-1 0 0 1 24 0)" /></svg>
export const ChordIcon = () => <svg {...base} width={20} height={20} strokeWidth={1.8}><path d="M16 3.5v14.5" /><ellipse cx="12" cy="6.5" rx="3.6" ry="2.1" fill="currentColor" stroke="none" /><ellipse cx="12" cy="12.2" rx="3.6" ry="2.1" fill="currentColor" stroke="none" /><ellipse cx="12" cy="17.9" rx="3.6" ry="2.1" fill="currentColor" stroke="none" /></svg>
export const SpeedIcon = () => <svg {...base} width={20} height={20} strokeWidth={1.8}><path d="M5.2 17.5a8.5 8.5 0 1 1 13.6 0" /><path d="M12 14l3.6-4.6" /><path d="M12 14h.01" strokeWidth={2.6} /></svg>
export const NamesIcon = () => <svg {...base} width={20} height={20} strokeWidth={1.8}><path d="M4 6h9l7 6-7 6H4z" /><path d="M8 12h.01" strokeWidth={2.6} /></svg>
export const LoopIcon = () => <svg {...base} width={20} height={20} strokeWidth={1.8}><path d="M17 2l4 4-4 4" /><path d="M3 11v-1a4 4 0 0 1 4-4h14" /><path d="M7 22l-4-4 4-4" /><path d="M21 13v1a4 4 0 0 1-4 4H3" /></svg>
export const Plus = () => <svg {...base} width={20} height={20}><path d="M12 5v14M5 12h14" /></svg>
export const Minus = () => <svg {...base} width={20} height={20}><path d="M5 12h14" /></svg>
export const Alert = () => <svg {...base} width={16} height={16} strokeWidth={1.8}><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16h.01" /></svg>
export const PlayIcon = () => <svg width={18} height={18} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>
export const PauseIcon = () => <svg width={18} height={18} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
export const Close = () => <svg {...base}><path d="M6 6l12 12M18 6L6 18" /></svg>
export const AudioFile = () => <svg {...base} width={26} height={26} strokeWidth={1.8}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><circle cx="10" cy="16" r="2" /><path d="M12 16v-5l3 1" /></svg>
export const MicOff = () => <svg {...base} width={26} height={26} strokeWidth={1.8}><path d="M9 9v2a3 3 0 0 0 5.1 2.1M15 9.3V5a3 3 0 0 0-5.9-.8" /><path d="M19 11a7 7 0 0 1-1.2 3.9M5 11a7 7 0 0 0 11.3 5.5M12 18v3" /><path d="M3 3l18 18" /></svg>
export const Check = () => <svg {...base} width={16} height={16} strokeWidth={3}><path d="M5 12l5 5 9-10" /></svg>
export const Upload = () => <svg {...base} strokeWidth={1.8}><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5" /><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" /></svg>
export const Mic = () => <svg {...base} strokeWidth={1.8}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
export const Trash = () => <svg {...base} width={20} height={20} strokeWidth={1.8}><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" /></svg>
export const UserIcon = () => <svg {...base} width={20} height={20} strokeWidth={1.8}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
export const SongsIcon = () => <svg {...base} width={16} height={16} strokeWidth={2}><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /></svg>
export const GoogleIcon = () => (
  <svg width={20} height={20} viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
)
