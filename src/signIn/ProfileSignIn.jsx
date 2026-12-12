import './startveil.css';

// Inside the startveil the sign-in sits in another landmark, so it cannot be <main>.
export default function ProfileSignIn({ onConnect, nested = false }) {
  const Landmark = nested ? 'section' : 'main';
  return <Landmark className="profile-sign-in" aria-label="Connect profile">
    <button type="button" onClick={onConnect}>Connect profile</button>
  </Landmark>;
}
