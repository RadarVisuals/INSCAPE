const UP_APP_RDNS = 'cloud.universalprofile.mobile';

// The Universal Profiles app marks the provider it puts in its own browser.
export function isInUpAppBrowser(windowObject = globalThis.window) {
  return windowObject?.lukso?.isInAppBrowser === true;
}

// The app may add its provider after the page has started; it then announces
// itself. Reports once, and returns how to stop listening.
export function watchUpAppBrowser(onDetected, windowObject = window) {
  const stop = () => {
    windowObject.removeEventListener('eip6963:announceProvider', onAnnouncement);
    windowObject.removeEventListener('ethereum#initialized', onInitialized);
  };
  const detected = () => {
    stop();
    onDetected();
  };
  function onAnnouncement(event) {
    if (event.detail?.info?.rdns === UP_APP_RDNS) detected();
  }
  function onInitialized() {
    if (isInUpAppBrowser(windowObject)) detected();
  }
  windowObject.addEventListener('eip6963:announceProvider', onAnnouncement);
  windowObject.addEventListener('ethereum#initialized', onInitialized);
  windowObject.dispatchEvent(new Event('eip6963:requestProvider'));
  return stop;
}
