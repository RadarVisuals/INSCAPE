import './startveil.css';

const UNIVERSAL_PROFILE_URL = 'https://my.universalprofile.cloud';

export default function ProfileSignIn({ onConnect }) {
  return <main className="profile-sign-in" aria-label="Sign in to Inscape">
    <div className="profile-sign-in__content">
      <h1 className="profile-sign-in__title">
        <span aria-hidden="true" className="startveil__intro-wordmark" />
        <span className="profile-sign-in__name">Inscape</span>
      </h1>
      <p>Curate, create and show your work on your Universal Profile.</p>
      <button type="button" onClick={onConnect}>Connect profile</button>
      <a href={UNIVERSAL_PROFILE_URL} target="_blank" rel="noopener noreferrer">
        No Universal Profile yet?
      </a>
    </div>
  </main>;
}
