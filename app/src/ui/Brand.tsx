/** The mark: two hands' notes falling onto the line where they are played. */
export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 32 32" aria-hidden="true">
      <rect className="logo-tile" x="0.5" y="0.5" width="31" height="31" rx="9" />
      <rect className="logo-left" x="7.5" y="10" width="4.5" height="10" rx="2.25" />
      <rect className="logo-right" x="13.75" y="6" width="4.5" height="15" rx="2.25" />
      <rect className="logo-left" x="20" y="12.5" width="4.5" height="7" rx="2.25" />
      <rect className="logo-line" x="6.5" y="23.5" width="19" height="1.6" rx="0.8" />
    </svg>
  )
}
