import { useEffect } from 'react';
import './startveil.css';
import { followWithEye } from './signInEye.js';
import { NO_PROFILE_YET, UNIVERSAL_PROFILE_URL, signInFrame, signInInside, signInLink } from './signInFrame.js';

const STYLE = signInFrame('.profile-sign-in', '.profile-sign-in__frame')
  + signInInside('.profile-sign-in__inside') + signInLink('.profile-sign-in a');

// The landing, and the step before the modal on a visited page: the drawing
// alone, until the sign-in modal lies over it with its buttons. Inside the startveil it sits in another landmark, so it cannot be <main>.
export default function ProfileSignIn({ failed = false, embedded = false, nested = false }) {
  const Landmark = nested ? 'section' : 'main';
  useEffect(() => followWithEye(), []);
  return <Landmark className="profile-sign-in" aria-label="Connect profile">
    <style>{STYLE}</style>
    <div className="profile-sign-in__room">
      <div className="profile-sign-in__frame">
        <div className="profile-sign-in__inside" />
        <h1 className="profile-sign-in__name">Inscape</h1>
        {!failed && !embedded && <p className="profile-sign-in__loading">One moment…</p>}
        {(failed || embedded) && <div className="profile-sign-in__instead" role="status">
          <p>{failed ? 'Signing in could not load. Check your connection.' : 'Connect your Universal Profile on this page to continue.'}</p>
          {failed && <button type="button" onClick={() => window.location.reload()}>Try again</button>}
        </div>}
        <a href={UNIVERSAL_PROFILE_URL} target="_blank" rel="noopener noreferrer">{NO_PROFILE_YET}</a>
      </div>
    </div>
  </Landmark>;
}
