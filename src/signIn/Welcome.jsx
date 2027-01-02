import { useEffect } from 'react';
import InscapeWordmark from '../app/menus/InscapeWordmark.jsx';
import { SIGN_IN_DRAWING, SIGN_IN_FONT, SIGN_IN_MARBLE } from './signInFrame.js';
import { loadCloth } from './signInWall.js';
import { asMask, useTogether, whenHere } from './together.js';
import './welcome.css';

// The page a newcomer is shown, and its picture: that page as it was on 29 December 2026.
const EXAMPLE = {
  name: 'VXCTXR',
  href: '/?view=0xf3c189819fd5b042f692983bfbfd57ab607ee709',
  picture: '/assets/brand/example-page.webp',
};

const PICTURE = [EXAMPLE.picture];
const PAGE = [SIGN_IN_FONT, '600 64px "Inscape Wordmark"', asMask(SIGN_IN_MARBLE), EXAMPLE.picture];

// What Inscape is, for who has never signed in here: one sentence, one example
// and the way in. Signing in itself is ProfileSignIn.
// It shows itself in one go, and stays until signing in can do the same (`busy`).
export default function Welcome({ onConnect, busy = false }) {
  const shown = useTogether(PAGE);
  // On a slow connection the page may be there before its picture.
  const pictured = useTogether(PICTURE, null);
  useEffect(() => {
    if (!shown) return;
    void whenHere(SIGN_IN_DRAWING);
    loadCloth().catch(() => {});
  }, [shown]);
  return <section className="welcome" aria-label="Welcome" data-shown={shown || undefined}>
    <div className="welcome__room">
      <div className="welcome__words">
        <h1><InscapeWordmark /></h1>
        <p>Turn the art on your Universal Profile into a page of your own.</p>
        <button type="button" data-sign-in-return aria-disabled={busy || undefined}
          onClick={busy ? undefined : onConnect}>{busy ? 'One moment…' : 'Connect profile'}</button>
      </div>
      <a className="welcome__example" href={EXAMPLE.href}>
        <img src={EXAMPLE.picture} width="1200" height="1078" alt="" decoding="sync"
          data-shown={pictured || undefined} />
        <span>See the page of {EXAMPLE.name}</span>
      </a>
    </div>
  </section>;
}
