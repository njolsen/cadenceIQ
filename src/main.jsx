import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { captureInstallPrompt } from './lib/install'
import { setUpAppScreen } from './lib/native'

setUpAppScreen() // the iPhone app's status bar and home indicator (CIQ-307)
captureInstallPrompt() // the browser offers it once, early; Settings shows it (CIQ-32)

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
