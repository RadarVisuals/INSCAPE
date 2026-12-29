// src/main.jsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './app/App.jsx';
import './app/theme/index.css';
import './app/theme/interfaceTheme.js';
import { pageTuningEnabled } from './app/tuning/pageTuning.js';

// Grain draws one dot per screen pixel, at every zoom and on every display.
const setDevicePixel = () => document.documentElement.style.setProperty('--device-pixel', `${1 / window.devicePixelRatio}px`);
setDevicePixel();
window.addEventListener('resize', setDevicePixel);

if (import.meta.env.PROD) {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    window.location.reload();
  }, { once: true });
}

const developmentPath = window.location.pathname.replace(/\/+$/, '');
const studioDevelopmentRoute = import.meta.env.DEV
  && developmentPath === '/development/owner/studio';
const EditorDevelopmentEntrance = import.meta.env.DEV
  ? React.lazy(() => import('./studio/editor/EditorDevelopmentEntrance.jsx'))
  : null;

// The floating tuning panel: in development, or with ?tune in the address.
const PageTuningPanel = pageTuningEnabled() ? React.lazy(() => import('./app/tuning/PageTuningPanel.jsx')) : null;

const developmentEntrance = studioDevelopmentRoute && EditorDevelopmentEntrance
  ? <EditorDevelopmentEntrance />
  : null;

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {developmentEntrance
      ? <React.Suspense fallback={<div className="mode-loading">Opening development workspace...</div>}>{developmentEntrance}</React.Suspense>
      : <App />}
    {PageTuningPanel && <React.Suspense fallback={null}><PageTuningPanel /></React.Suspense>}
  </React.StrictMode>,
);
