import './startveil.css';
import InscapeWordmark from '../app/menus/InscapeWordmark.jsx';

const UNIVERSAL_PROFILE_URL = 'https://my.universalprofile.cloud';

// Inside the startveil the sign-in sits in another landmark, so it cannot be <main>.
export default function ProfileSignIn({ onConnect, nested = false }) {
  const Landmark = nested ? 'section' : 'main';
  return <Landmark className="profile-sign-in" aria-label="Connect profile">
    <div className="profile-sign-in__content">
      <h1 className="profile-sign-in__title">
        <InscapeWordmark className="startveil__intro-wordmark" />
        <span className="profile-sign-in__name">Inscape</span>
      </h1>
      <p>Curate, create and show your work on your Universal Profile.</p>
      <button type="button" data-sign-in-return onClick={onConnect}>Connect profile</button>
      <a href={UNIVERSAL_PROFILE_URL} target="_blank" rel="noopener noreferrer">
        No Universal Profile yet?
      </a>
    </div>
  </Landmark>;
}
