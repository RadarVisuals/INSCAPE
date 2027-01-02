import { useEffect } from 'react';
import '../app/menus/inscapeWordmark.css';
import './startveil.css';
import { followWithEye } from './signInEye.js';
import {
  NO_PROFILE_YET, SIGN_IN_DRAWING, UNIVERSAL_PROFILE_URL, signInFrame, signInLink, signInPill, signInWord,
} from './signInFrame.js';
import { useTogether } from './together.js';

const STYLE = signInFrame('.profile-sign-in', '.profile-sign-in__frame')
  + signInWord('.profile-sign-in__name') + signInPill('.profile-sign-in button') + signInLink('.profile-sign-in a');

// The landing, and the step before the modal on a visited page: the drawing
// alone, until the sign-in modal lies over it with its buttons. Inside the startveil it sits in another landmark, so it cannot be <main>.
// Where the modal comes by itself (`waits`), the drawing gives it a moment, so that
// both show in one go.
export default function ProfileSignIn({ failed = false, embedded = false, nested = false, waits = false }) {
  const Landmark = nested ? 'section' : 'main';
  const drawn = useTogether(SIGN_IN_DRAWING);
  const alone = failed || embedded;
  useEffect(() => followWithEye(), []);
  return <Landmark className="profile-sign-in" aria-label="Connect profile"
    data-drawn={drawn || undefined} data-waits={(waits && !alone) || undefined}>
    <style>{STYLE}</style>
    <div className="profile-sign-in__room">
      <div className="profile-sign-in__frame">
        <h1 className="profile-sign-in__name">inscape</h1>
        {!alone && <p className="profile-sign-in__loading">One moment…</p>}
        {alone && <div className="profile-sign-in__instead" role="status">
          <p>{failed ? 'Signing in could not load. Check your connection.' : 'Connect your Universal Profile on this page to continue.'}</p>
          {failed && <button type="button" onClick={() => window.location.reload()}>Try again</button>}
        </div>}
        <a href={UNIVERSAL_PROFILE_URL} target="_blank" rel="noopener noreferrer">{NO_PROFILE_YET}</a>
      </div>
    </div>
  </Landmark>;
}
