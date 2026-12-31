// src/main.jsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './app/App.jsx';
import { StartupDestinationBoundary } from './signIn/StartupDestinationContext.jsx';
import './app/theme/index.css';
import './app/theme/interfaceTheme.js';
import './ui/inscapeGrain.css';
// From the start, so a reload with a work open leaves no empty step behind.
import './ui/useBackButton.js';
import { reloadForNewVersion } from './app/reloadForNewVersion.js';
import { startTabIcon } from './app/tabIcon/tabIcon.js';
import { trackKeyboardFocus } from './app/focus/keyboardFocus.js';

trackKeyboardFocus();
startTabIcon();

// Grain draws one dot per screen pixel, at every zoom and on every display.
const setDevicePixel = () => document.documentElement.style.setProperty('--device-pixel', `${1 / window.devicePixelRatio}px`);
setDevicePixel();
window.addEventListener('resize', setDevicePixel);

if (import.meta.env.PROD) reloadForNewVersion();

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
      : <StartupDestinationBoundary><App /></StartupDestinationBoundary>}
  </React.StrictMode>,
);
