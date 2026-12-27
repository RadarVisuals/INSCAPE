import { createIntlService, setIntlService } from '@lukso/core/services/intl';

// The buttons say what happens, not which technique does it. Every text
// left out here stays LUKSO's own.
const COMPUTER = {
  connect_modal_connectors_up_mobile: 'Scan with your phone',
  connect_modal_connectors_up_browser_extension: 'Browser extension',
};
// On a phone the first opens Inscape inside the UP! App, the second signs in here.
const PHONE = {
  connect_modal_connectors_up_app_browser: 'Open Inscape in the UP! App',
  connect_modal_connectors_up_mobile: 'Log in with the UP! App',
};

export function nameSignInButtons(userAgent = globalThis.navigator?.userAgent || '') {
  const phone = /Mobi|Android|iPhone|iPad/i.test(userAgent);
  setIntlService(createIntlService({ locale: 'en-US', messages: phone ? PHONE : COMPUTER }));
}
