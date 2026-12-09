import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import AppShell from './components/layout/AppShell'
import AuthGate from './components/auth/AuthGate'
import AthleteSection from './sections/athlete/AthleteSection'
import EquipmentSection from './sections/equipment/EquipmentSection'
import SocialSection from './sections/social/SocialSection'
import { AuthProvider } from './context/AuthContext'
import { ProfileProvider } from './context/ProfileContext'
import { StravaProvider } from './context/StravaContext'
import './styles/global.css'

export default function App() {
  return (
    <AuthProvider>
      <AuthGate>
        <ProfileProvider>
          <StravaProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/" element={<AppShell />}>
                  <Route index element={<Navigate to="/athlete" replace />} />
                  <Route path="athlete"   element={<AthleteSection />} />
                  <Route path="equipment" element={<EquipmentSection />} />
                  <Route path="social"    element={<SocialSection />} />
                  <Route path="analytics" element={<Navigate to="/athlete" replace />} />
                </Route>
              </Routes>
            </BrowserRouter>
          </StravaProvider>
        </ProfileProvider>
      </AuthGate>
    </AuthProvider>
  )
}
