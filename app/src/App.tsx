import { useEffect, useRef } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router'
import { AccountScreen } from './account/AccountScreen'
import { useAccount } from './account/store'
import { getApi } from './api/client'
import { getAuth } from './auth/client'
import { productMode } from './auth/mode'
import { RequireAccount } from './auth/RequireAccount'
import { startSession, takeReturnTo, useSession } from './auth/session'
import { SignInScreen } from './auth/SignInScreen'
import { PlansScreen } from './billing/PlansScreen'
import { LegalScreen } from './legal/LegalScreen'
import { LibraryScreen } from './library/LibraryScreen'
import { LearnScreen } from './learn/LearnScreen'
import { LessonScreen } from './learn/LessonScreen'
import { NewSongScreen } from './newsong/NewSongScreen'
import { PlayerScreen } from './player/PlayerScreen'
import { ProcessingScreen } from './processing/ProcessingScreen'
import { DEMO_ID } from './song/loader'
import { WelcomeScreen } from './welcome/WelcomeScreen'

function Home() {
  return useSession((s) => s.status) === 'signedIn' ? <LibraryScreen /> : <WelcomeScreen />
}

function SongRoute() {
  const { id } = useParams()
  return id === DEMO_ID ? <PlayerScreen /> : <RequireAccount><PlayerScreen /></RequireAccount>
}

function ProductRoutes() {
  const status = useSession((s) => s.status)
  const navigate = useNavigate()
  const location = useLocation()
  const resolved = useRef(false)

  useEffect(() => {
    const auth = getAuth()
    return auth ? startSession(auth) : undefined
  }, [])

  useEffect(() => {
    if (status === 'loading') return
    const api = getApi()
    if (status === 'signedIn' && api) void useAccount.getState().load(api)
    else useAccount.getState().clear()
  }, [status])

  useEffect(() => {
    if (status === 'loading' || resolved.current) return
    // Only a sign-in that left the page (Google) comes back through here with a place to return to.
    resolved.current = true
    const returnTo = takeReturnTo()
    if (status === 'signedIn' && returnTo && location.pathname === '/') navigate(returnTo, { replace: true })
  }, [status, navigate, location.pathname])

  if (status === 'loading') return <div className="player-message" aria-busy="true" />
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/signin" element={<SignInScreen />} />
      <Route path="/plans" element={<RequireAccount><PlansScreen /></RequireAccount>} />
      <Route path="/account" element={<RequireAccount><AccountScreen /></RequireAccount>} />
      <Route path="/terms" element={<LegalScreen page="terms" />} />
      <Route path="/privacy" element={<LegalScreen page="privacy" />} />
      <Route path="/refunds" element={<LegalScreen page="refunds" />} />
      <Route path="/new" element={<RequireAccount><NewSongScreen /></RequireAccount>} />
      <Route path="/learn" element={<LearnScreen />} />
      <Route path="/learn/:lessonId" element={<LessonScreen />} />
      <Route path="/processing/:jobId" element={<RequireAccount><ProcessingScreen /></RequireAccount>} />
      <Route path="/song/:id" element={<SongRoute />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

function PersonalRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LibraryScreen />} />
      <Route path="/new" element={<NewSongScreen />} />
      <Route path="/learn" element={<LearnScreen />} />
      <Route path="/learn/:lessonId" element={<LessonScreen />} />
      <Route path="/processing/:jobId" element={<ProcessingScreen />} />
      <Route path="/song/:id" element={<PlayerScreen />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export function App() {
  return <BrowserRouter>{productMode() ? <ProductRoutes /> : <PersonalRoutes />}</BrowserRouter>
}
