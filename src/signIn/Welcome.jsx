import InscapeWordmark from '../app/menus/InscapeWordmark.jsx';
import './welcome.css';

// The page a newcomer is shown, and its picture: that page as it was on 29 December 2026.
const EXAMPLE = {
  name: 'VXCTXR',
  href: '/?view=0xf3c189819fd5b042f692983bfbfd57ab607ee709',
  picture: '/assets/brand/example-page.webp',
};

// What Inscape is, for who has never signed in here: one sentence, one example
// and the way in. Signing in itself is ProfileSignIn.
export default function Welcome({ onConnect }) {
  return <section className="welcome" aria-label="Welcome">
    <div className="welcome__room">
      <div className="welcome__words">
        <h1><InscapeWordmark /></h1>
        <p>Turn the art on your Universal Profile into a page of your own.</p>
        <button type="button" data-sign-in-return onClick={onConnect}>Connect profile</button>
      </div>
      <a className="welcome__example" href={EXAMPLE.href}>
        <img src={EXAMPLE.picture} width="1200" height="1078" alt="" />
        <span>See the page of {EXAMPLE.name}</span>
      </a>
    </div>
  </section>;
}
