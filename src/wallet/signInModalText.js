import { createIntlService, setIntlService } from '@lukso/core/services/intl';
import { NO_PROFILE_YET } from '../signIn/signInFrame.js';

// The buttons say what happens, not which technique does it. Every text
// left out here stays LUKSO's own.
const COMPUTER = {
  connect_modal_connectors_up_mobile: 'Scan with your phone',
  connect_modal_connectors_up_browser_extension: 'Browser extension',
};
// On a phone the first opens Inscape inside the UP! App, the second signs in here.
// LUKSO's link to the app is where a newcomer on a phone starts.
const PHONE = {
  connect_modal_up_app_browser_get_app: NO_PROFILE_YET,
  connect_modal_connectors_up_app_browser: 'Open Inscape in the UP! App',
  connect_modal_connectors_up_mobile: 'Log in with the UP! App',
};

export function nameSignInButtons(userAgent = globalThis.navigator?.userAgent || '') {
  const phone = /Mobi|Android|iPhone|iPad/i.test(userAgent);
  setIntlService(createIntlService({ locale: 'en-US', messages: phone ? PHONE : COMPUTER }));
}
