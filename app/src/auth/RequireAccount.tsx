import { useRef, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useSession } from './session'

/**
 * Sends visitors without a session to sign in, and brings them back here afterwards.
 * Someone who signs out while on the page goes home instead: they chose to leave.
 */
export function RequireAccount({ children }: { children: ReactNode }) {
  const status = useSession((s) => s.status)
  const expired = useSession((s) => s.expired)
  const location = useLocation()
  const wasSignedIn = useRef(false)
  if (status === 'signedIn') {
    wasSignedIn.current = true
    return children
  }
  if (wasSignedIn.current && !expired) return <Navigate to="/" replace />
  return <Navigate to="/signin" state={{ from: location.pathname }} replace />
}
