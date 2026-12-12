import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { captureInstallPrompt } from './lib/install'

captureInstallPrompt() // the browser offers it once, early; Settings shows it (CIQ-32)

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
