// src/main.jsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './app/App.jsx';
import './app/theme/index.css';
import './app/theme/interfaceTheme.js';

// TEMPORARY (branch mobiel-gallery): diagnosing the Gallery flight in Safari.
if (new URLSearchParams(location.search).get('meter') === '1') import('./app/flightMeter.js').then(module => module.startFlightMeter());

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

const developmentEntrance = studioDevelopmentRoute && EditorDevelopmentEntrance
  ? <EditorDevelopmentEntrance />
  : null;

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {developmentEntrance
      ? <React.Suspense fallback={<div className="mode-loading">Opening development workspace...</div>}>{developmentEntrance}</React.Suspense>
      : <App />}
  </React.StrictMode>,
);
