import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import AppShell from './components/layout/AppShell'
import AuthGate from './components/auth/AuthGate'
import AthleteSection from './sections/athlete/AthleteSection'
import EquipmentSection from './sections/equipment/EquipmentSection'
import SocialSection from './sections/social/SocialSection'
import LegalPage from './sections/legal/LegalPage'
import LandingPage from './sections/landing/LandingPage'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ProfileProvider } from './context/ProfileContext'
import { StravaProvider } from './context/StravaContext'
import ConnectAppsGate from './components/profile/ConnectAppsGate'
import './styles/global.css'

// / is the public landing page for anyone signed out (CIQ-41); /privacy and /terms are public
// (CIQ-34); everything else is behind sign-in.
export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/privacy" element={<LegalPage doc="privacy" />} />
          <Route path="/terms"   element={<LegalPage doc="terms" />} />
          <Route path="*" element={<SignedInApp />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}

// Signed in (or local-only, with no sign-in) → the app; signed out → the landing page.
// The sign-in email link comes back to /, so wait for the session before choosing.
function Home() {
  const { enabled, loading, session } = useAuth()
  if (!enabled || session) return <Navigate to="/athlete" replace />
  if (loading) return <div className="h-screen" style={{ backgroundColor: 'var(--color-navy)' }} />
  return <LandingPage />
}

function SignedInApp() {
  return (
    <AuthGate>
      <ProfileProvider>
        <StravaProvider>
          <ConnectAppsGate>
            <Routes>
              <Route path="/" element={<AppShell />}>
                <Route path="athlete"   element={<AthleteSection />} />
                <Route path="equipment" element={<EquipmentSection />} />
                <Route path="social"    element={<SocialSection />} />
                <Route path="analytics" element={<Navigate to="/athlete" replace />} />
              </Route>
            </Routes>
          </ConnectAppsGate>
        </StravaProvider>
      </ProfileProvider>
    </AuthGate>
  )
}
