import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App.jsx'

// Register the PWA service worker
const updateSW = registerSW({
  onNeedRefresh() {
    if (confirm('New updates are available! Would you like to reload the app to update?')) {
      updateSW(true);
    }
  },
  onOfflineReady() {
    console.log('Price Tracker is now available offline!');
  },
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
