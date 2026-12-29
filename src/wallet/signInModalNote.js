import { isStillAsking } from './extensionAnswer.js';
import { NO_PROFILE_YET, UNIVERSAL_PROFILE_URL } from '../signIn/signInFrame.js';

const DECLINED = 'The sign-in was declined or took too long. Please try again.';
const NOT_A_PROFILE = 'That account is not a Universal Profile. Please try another.';
const STILL_ASKING = 'Your extension is still asking. Open it to answer.';
let note = '';
// Why the code for the phone was asked for: says more than how that then ended.
let fallback = '';

const noteFor = error => {
  if (!error) return '';
  if (error.code === 'NOT_A_UNIVERSAL_PROFILE') return NOT_A_PROFILE;
  return isStillAsking(error) ? STILL_ASKING : fallback || DECLINED;
};

// Under LUKSO's buttons: a way out for newcomers, and what went wrong with the
// last try. LUKSO shows neither. Its own link to the app, on phones, has the
// same words and takes the place of ours.
export function addSignInNote(registry = globalThis.customElements) {
  registry?.get('connection-view')?.addInitializer?.(view => {
    const link = Object.assign(document.createElement('a'), {
      className: 'sign-in-link', href: UNIVERSAL_PROFILE_URL, target: '_blank', rel: 'noopener noreferrer', textContent: NO_PROFILE_YET,
    });
    const line = Object.assign(document.createElement('p'), { className: 'sign-in-note' });
    line.setAttribute('role', 'alert');
    let trying = false;
    view.addController({
      hostDisconnected() { fallback = ''; },
      hostUpdated() {
        if (!link.parentNode) view.renderRoot.append(link, line);
        link.hidden = Boolean(view.renderRoot.querySelector('a:not(.sign-in-link)'));
        if (view.isConnecting && !trying) {
          note = '';
          fallback = '';
        }
        trying = view.isConnecting;
        if (line.textContent !== note) line.textContent = note;
      },
    });
  });
}

export function noteFallback(view, words) {
  fallback = words;
  note = words;
  view.requestUpdate();
}

export function noteSignIn(modal, error) {
  note = noteFor(error);
  modal?.shadowRoot?.querySelector('connection-view')?.requestUpdate();
}
