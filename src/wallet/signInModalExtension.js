import { canTryAgain } from './extensionAnswer.js';
import { noteFallback } from './signInModalNote.js';
import { nameSignInButtons, sayExtensionFailed } from './signInModalText.js';

// How long the extension may leave the visitor waiting without its window showing.
export const SILENT_MS = 10_000;
// How long making the code may keep the buttons away.
export const CODE_MS = 12_000;
const LOOK_MS = 500;

let askedExtensions = 0;
// A late answer of the extension may not take away the code that replaced it.
export const extensionStillAsked = () => askedExtensions > 0;

// The extension's window takes the focus from the page. While the page keeps it,
// nobody is reading a question there. Returns how to stop watching.
export function watchForSilence(onSilent, { page = document, silentMs = SILENT_MS } = {}) {
  let waited = 0;
  const timer = setInterval(() => {
    waited = page.hasFocus() ? waited + LOOK_MS : 0;
    if (waited < silentMs) return;
    clearInterval(timer);
    onSilent();
  }, LOOK_MS);
  return () => clearInterval(timer);
}

// Without a connection the code never comes, and LUKSO holds its buttons for about
// a minute. Give them back sooner; a code that still comes shows itself.
async function giveButtonsBack(view, reason, codeMs) {
  await view.updateComplete;
  noteFallback(view, `${reason}. Making a phone code…`);
  await new Promise(resolve => { setTimeout(resolve, codeMs); });
  if (!inOpenModal(view)) return;
  view.isConnecting = false;
  view.connectingRdns = undefined;
  noteFallback(view, `${reason}. No code for your phone either.`);
}

const inOpenModal = view => view.isConnected && view.getRootNode().host?.open === true;

// LUKSO's button for the extension, and what comes when that leads nowhere: the
// code for the phone, with the reason above it. LUKSO itself opens the extension's
// store when it finds none, and says nothing about the other failures.
export function withPhoneFallback(view, connect, options) {
  return async () => {
    let answer = null;
    let left = false;
    const showCode = reason => {
      if (left || !inOpenModal(view)) return;
      left = true;
      const said = sayExtensionFailed(reason);
      view.handleConnectMobile();
      void giveButtonsBack(view, said, options?.codeMs ?? CODE_MS);
    };
    const note = ({ type, detail }) => { answer = { connected: type === 'on-connect', error: detail?.error }; };
    view.addEventListener('on-connect', note);
    view.addEventListener('on-error', note);
    const stopWatching = watchForSilence(() => showCode('silent'), options);
    askedExtensions += 1;
    try { await connect(); }
    finally {
      stopWatching();
      askedExtensions -= 1;
      view.removeEventListener('on-connect', note);
      view.removeEventListener('on-error', note);
    }
    if (!answer) showCode('missing');
    else if (!answer.connected && !canTryAgain(answer.error)) showCode('failed');
  };
}

export function addPhoneFallback(registry = globalThis.customElements) {
  registry?.get('connection-view')?.addInitializer?.(view => {
    let ready = false;
    view.addController({
      hostConnected() {
        nameSignInButtons();
        if (ready || !view.handleConnectExtension || !view.handleConnectMobile) return;
        ready = true;
        view.handleConnectExtension = withPhoneFallback(view, view.handleConnectExtension);
      },
    });
  });
}

// On a computer the extension is the way in that asks least, so it comes before the
// code for the phone, which LUKSO puts first. A browser without extensions keeps
// LUKSO's order: there the code is the only button that works.
export function putExtensionFirst(registry = globalThis.customElements) {
  registry?.get('connection-view')?.addInitializer?.(view => {
    const render = view.renderConnectors;
    if (!render) return;
    view.renderConnectors = () => {
      const buttons = render.call(view);
      const swap = !view.device?.isMobile && !view.isEmbed && view.browserSupportExtension;
      return swap ? buttons.reverse() : buttons;
    };
  });
}
