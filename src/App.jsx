import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import AppShell from './components/layout/AppShell'
import AuthGate from './components/auth/AuthGate'
import AthleteSection from './sections/athlete/AthleteSection'
import EquipmentSection from './sections/equipment/EquipmentSection'
import SocialSection from './sections/social/SocialSection'
import LegalPage from './sections/legal/LegalPage'
import UnsubscribePage from './sections/unsubscribe/UnsubscribePage'
import LandingPage from './sections/landing/LandingPage'
import AccountPage from './sections/account/AccountPage'
import { cameFromEmailLink } from './lib/authLink'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ProfileProvider } from './context/ProfileContext'
import { TierProvider } from './context/TierContext'
import { StravaProvider } from './context/StravaContext'
import ConnectAppsGate from './components/profile/ConnectAppsGate'
import PlanSetupGate from './components/profile/PlanSetupGate'
import './styles/global.css'
import { NATIVE } from './lib/native'

// / is the public landing page (CIQ-41; signed in, it offers Open CadenceIQ and the account,
// CIQ-96); /privacy and /terms are public (CIQ-34); everything else is behind sign-in,
// /account (the portal's account home, CIQ-96) included.

// Read at load, before Supabase takes the session out of the address.
const FROM_EMAIL_LINK = cameFromEmailLink(window.location)
export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/privacy" element={<LegalPage doc="privacy" />} />
          <Route path="/terms"   element={<LegalPage doc="terms" />} />
          <Route path="/unsubscribe" element={<UnsubscribePage />} />
          <Route path="*" element={<SignedInApp />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}

// The landing page, for riders signed in or not; local-only mode (no accounts) and a visit
// from a sign-in email link (which comes back to /) go straight to the app.
function Home() {
  const { enabled, loading } = useAuth()
  // The iPhone app (CIQ-204) opens on the app itself, never the landing page.
  if (!enabled || NATIVE) return <Navigate to="/athlete" replace />
  // Wait for the session first: Supabase reads it from the address while loading.
  if (loading) return <div className="h-screen" style={{ backgroundColor: 'var(--color-navy)' }} />
  if (FROM_EMAIL_LINK) return <Navigate to="/athlete" replace />
  return <LandingPage />
}

function SignedInApp() {
  return (
    <AuthGate>
      <ProfileProvider>
        <TierProvider>
        <StravaProvider>
          <ConnectAppsGate>
            <PlanSetupGate>
              <Routes>
                <Route path="account" element={<AccountPage />} />
                <Route path="/" element={<AppShell />}>
                  <Route path="athlete"   element={<AthleteSection />} />
                  <Route path="equipment" element={<EquipmentSection />} />
                  <Route path="social"    element={<SocialSection />} />
                  <Route path="analytics" element={<Navigate to="/athlete" replace />} />
                </Route>
              </Routes>
            </PlanSetupGate>
          </ConnectAppsGate>
        </StravaProvider>
        </TierProvider>
      </ProfileProvider>
    </AuthGate>
  )
}
