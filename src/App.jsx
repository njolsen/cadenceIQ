import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import AppShell from './components/layout/AppShell'
import AuthGate from './components/auth/AuthGate'
import AthleteSection from './sections/athlete/AthleteSection'
import EquipmentSection from './sections/equipment/EquipmentSection'
import SocialSection from './sections/social/SocialSection'
import LegalPage from './sections/legal/LegalPage'
import { AuthProvider } from './context/AuthContext'
import { ProfileProvider } from './context/ProfileContext'
import { StravaProvider } from './context/StravaContext'
import ConnectAppsGate from './components/profile/ConnectAppsGate'
import './styles/global.css'

// /privacy and /terms are public (CIQ-34); everything else is behind sign-in.
export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/privacy" element={<LegalPage doc="privacy" />} />
        <Route path="/terms"   element={<LegalPage doc="terms" />} />
        <Route path="*" element={<SignedInApp />} />
      </Routes>
    </BrowserRouter>
  )
}

function SignedInApp() {
  return (
    <AuthProvider>
      <AuthGate>
        <ProfileProvider>
          <StravaProvider>
            <ConnectAppsGate>
              <Routes>
                <Route path="/" element={<AppShell />}>
                  <Route index element={<Navigate to="/athlete" replace />} />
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
    </AuthProvider>
  )
}
