import { useEffect, useLayoutEffect, useRef } from 'react';
import '../app/menus/inscapeWordmark.css';
import './startveil.css';
import { followWithEye } from './signInEye.js';
import {
  NO_PROFILE_YET, SIGN_IN_DRAWING, SIGN_IN_TITLE, UNIVERSAL_PROFILE_URL, signInFrame, signInLink, signInNote,
  signInPaper, signInRow, signInRows, signInTitle,
} from './signInFrame.js';
import { holdWall } from './signInWall.js';
import { useTogether } from './together.js';

const STYLE = signInFrame('.profile-sign-in', '.profile-sign-in__frame')
  + signInPaper('.profile-sign-in__paper') + signInTitle('.profile-sign-in h1') + signInNote('.profile-sign-in p')
  + signInRows('.profile-sign-in__rows') + signInRow('.profile-sign-in button') + signInLink('.profile-sign-in a');

// The landing, and the step before the modal on a visited page: the window
// without its rows, until the sign-in modal lies over it with them. Inside the startveil it sits in another landmark, so it cannot be <main>.
// Where the modal comes by itself (`waits`), the drawing gives it a moment, so that
// both show in one go.
export default function ProfileSignIn({ failed = false, embedded = false, nested = false, waits = false }) {
  const Landmark = nested ? 'section' : 'main';
  const drawn = useTogether(SIGN_IN_DRAWING);
  const alone = failed || embedded;
  const screen = useRef(null);
  useLayoutEffect(() => holdWall(screen.current), []);
  useEffect(() => followWithEye(), []);
  return <Landmark ref={screen} className="profile-sign-in" aria-label="Connect profile"
    data-drawn={drawn || undefined} data-waits={(waits && !alone) || undefined}>
    <style>{STYLE}</style>
    <div className="profile-sign-in__room">
      <div className="profile-sign-in__frame">
        <div className="profile-sign-in__paper">
          <h1>{SIGN_IN_TITLE}</h1>
          {!alone && <p className="profile-sign-in__loading">One moment…</p>}
          {alone && <p role="status">{failed
            ? 'Signing in could not load. Check your connection.' : 'Connect your Universal Profile on this page to continue.'}</p>}
          {failed && <div className="profile-sign-in__rows">
            <button type="button" onClick={() => window.location.reload()}>Try again</button>
          </div>}
          <a href={UNIVERSAL_PROFILE_URL} target="_blank" rel="noopener noreferrer">{NO_PROFILE_YET}</a>
        </div>
      </div>
    </div>
  </Landmark>;
}
