import { useEffect, useState } from 'react';
import { isInUpAppBrowser, watchUpAppBrowser } from './upAppBrowser.js';

// Whether Inscape runs inside the Universal Profiles app's own browser.
export default function useUpAppBrowser() {
  const [inApp, setInApp] = useState(() => isInUpAppBrowser());
  useEffect(() => {
    if (inApp) return undefined;
    return watchUpAppBrowser(() => setInApp(true));
  }, [inApp]);
  return inApp;
}
