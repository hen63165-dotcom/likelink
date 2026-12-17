import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
// Ultra-Luxury Minimalist Theme (2026) — imported into the bundle so the
// redesign ships with every production build. Keep in sync with the
// /public/luxury.css copy that index.html & login.html also load via <link>.
import './luxury.css'
// LikeLink Studio — dark premium command-center surface (2026 redesign).
import './studio.css'
import './studio-home.css'
// LikeLink public site — editorial commerce design system (scoped to .lx).
import './public.css'
// AURA phase 1: the shell's additions (the saved drawer, the header's counts, the top line), after the editorial look.
import './aura.css'
// The Studio in the site's editorial line (the owner, 6.12): last, so it wins over the dark Studio sheets above.
import './studioEditorial.css'
// Shared signature: visual only, scoped to the public and Studio surfaces.
import './signature.css'
// Auto-Heal runtime — catches errors, repairs corrupt storage, and keeps
// the app booting cleanly on every visit (self-updating, self-repairing).
import { installGlobalErrorHealing } from './lib/autoHeal.js'
// PWA layer — Service Worker (offline-first), install prompt,
// share-target capture and push subscription plumbing.
import './lib/pwa.js'
// Referral tracking — reads ?ref=<slug> from the URL on load and stores it
// in sessionStorage so the marketeer signup flow can attach it.
import { initReferral } from './lib/referral.js'

installGlobalErrorHealing();
initReferral();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
