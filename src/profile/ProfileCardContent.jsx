import { createContext, useLayoutEffect, useRef, useState } from 'react';
import { Link2, UserRound } from 'lucide-react';
import { selectProfilePortraitUrl } from './identity/domain/profileIdentity.js';
import LibraryArtworkImage from '../artwork/LibraryArtworkImage.jsx';

// The profile model a page already built, so a bento card shows exactly the
// card the Profile page shows.
export const ProfileCardModel = createContext(null);

function ProfileCardPortrait({ identity, officialProfile }) {
  const frame = useRef(null);
  const [pixels, setPixels] = useState(0);
  const [failedUrls, setFailedUrls] = useState([]);
  useLayoutEffect(() => {
    const node = frame.current;
    // Layout width ignores ancestor transforms, which a ResizeObserver never
    // reports: a cell that opens scaled down must not lock in a tiny source.
    // A sharper source already loaded is kept when the card gets smaller.
    const measure = () => setPixels(previous => Math.max(previous,
      Math.ceil(Math.max(node.offsetWidth, node.getBoundingClientRect().width) * window.devicePixelRatio)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    window.addEventListener('resize', measure);
    return () => { observer.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  const fallback = identity?.status === 'RESOLVED' ? identity.avatarUrl : officialProfile.avatarUrl;
  const src = pixels && (selectProfilePortraitUrl(identity?.profileImageCandidates, pixels, failedUrls)
    || (!failedUrls.includes(fallback) && fallback));
  return <span className="visitor-portrait" ref={frame}>
    {src ? <LibraryArtworkImage key={src} src={src} alt={officialProfile.name}
      onError={() => setFailedUrls(previous => [...previous, src])} />
      : <UserRound aria-hidden="true" />}
  </span>;
}

// Portrait, name, role, statement, tags, facts and links: the one profile card.
export default function ProfileCardContent({ model, identity, Heading = 'h1', headingId, links = true }) {
  const { officialProfile, authoredProfile, profile } = model;
  const paragraphs = (profile.description || '').split(/\n\s*\n/u).map(p => p.trim()).filter(Boolean);
  const contacts = links ? model.links.filter(link => link.kind === 'AUTHORED') : [];
  return <div className="visitor-profile-body">
    <ProfileCardPortrait key={model.address} identity={identity} officialProfile={officialProfile} />
    <section className="visitor-copy">
      <header>
        <Heading id={headingId}>{officialProfile.name}</Heading>
        {authoredProfile.title && <p className="visitor-role">{authoredProfile.title}</p>}
      </header>
      {paragraphs.length > 0 && <div className="visitor-statement">{paragraphs.map((p, i) => <p key={i}>{p}</p>)}</div>}
      {profile.tags.length > 0 && <ul className="visitor-tags" aria-label="Disciplines">
        {profile.tags.map(tag => <li key={tag}>{tag}</li>)}</ul>}
      {model.card?.fields?.length > 0 && <dl className="visitor-profile-facts">{model.card.fields.map(field =>
        <div key={field.id}><dt>{field.label}</dt><dd>{field.type === 'list' ? field.value.join(' · ') : field.value}</dd></div>)}
      </dl>}
      {contacts.length > 0 && <nav className="visitor-contacts" aria-label="Profile links">{contacts.map(link =>
        <a key={link.id} href={link.url} target="_blank" rel="noreferrer"><Link2 size={13} aria-hidden="true" />{link.label}</a>)}
      </nav>}
    </section>
  </div>;
}
