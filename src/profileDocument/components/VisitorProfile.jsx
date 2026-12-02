import { useLayoutEffect, useRef, useState } from 'react';
import { selectProfilePortraitUrl } from '../../profileIdentity/domain/profileIdentity.js';
import { useStartupDestinationReady } from '../../startveil/StartupDestinationContext.jsx';
import { Link2, UserRound } from 'lucide-react';
import LibraryArtworkImage from '../../public/ownerSystemWorkflow/LibraryArtworkImage.jsx';
import './publishedCompositions.css';

export function VisitorPortrait({ src, name = '', className }) {
  const [failedSource, setFailedSource] = useState(null);
  return <span className={className}>
    {src && src !== failedSource ? <LibraryArtworkImage src={src} alt={name} onError={() => setFailedSource(src)} />
      : <UserRound aria-hidden="true" />}
  </span>;
}

function ProfileCardPortrait({ identity, officialProfile }) {
  const frame = useRef(null);
  const [pixels, setPixels] = useState(0);
  const [failedUrls, setFailedUrls] = useState([]);
  useLayoutEffect(() => {
    const node = frame.current;
    const measure = () => setPixels(Math.ceil(node.getBoundingClientRect().width * window.devicePixelRatio));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node, { box: 'device-pixel-content-box' });
    window.addEventListener('resize', measure);
    return () => { observer.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  const fallback = identity?.status === 'RESOLVED' ? identity.avatarUrl : officialProfile.avatarUrl;
  const src = pixels && (selectProfilePortraitUrl(identity?.profileImageCandidates, pixels, failedUrls)
    || (!failedUrls.includes(fallback) && fallback));
  return <span className="visitor-portrait" ref={frame}>
    {src ? <LibraryArtworkImage key={src} src={src} alt={officialProfile.name} onError={() => setFailedUrls(previous => [...previous, src])} />
      : <UserRound aria-hidden="true" />}
  </span>;
}

export default function VisitorProfile({ model, identity, backgroundReady = true }) {
  const identityPending = identity?.status === 'IDLE' || identity?.status === 'LOADING';
  useStartupDestinationReady(!identityPending && backgroundReady);
  const { officialProfile, authoredProfile, profile } = model;
  const paragraphs = (profile.description || '').split(/\n\s*\n/u).map(p => p.trim()).filter(Boolean);
  const contacts = model.links.filter(link => link.kind === 'AUTHORED');
  return <main tabIndex={-1} data-published-focus-fallback className="visitor-profile-card" aria-labelledby="visitor-name">
    <div className="visitor-profile-stage">
      <div className="visitor-profile-body">
        <ProfileCardPortrait key={model.address} identity={identity} officialProfile={officialProfile} />
        <section className="visitor-copy">
          <header><h1 id="visitor-name">{officialProfile.name}</h1>{authoredProfile.title && <p className="visitor-role">{authoredProfile.title}</p>}</header>
          {paragraphs.length > 0 && <div className="visitor-statement">{paragraphs.map((p, i) => <p key={i}>{p}</p>)}</div>}
          {profile.tags.length > 0 && <ul className="visitor-tags" aria-label="Disciplines">{profile.tags.map(tag => <li key={tag}>{tag}</li>)}</ul>}
          {model.card?.fields?.length > 0 && <dl className="visitor-profile-facts">{model.card.fields.map(field => <div key={field.id}>
            <dt>{field.label}</dt><dd>{field.type === 'list' ? field.value.join(' · ') : field.value}</dd>
          </div>)}</dl>}
          {contacts.length > 0 && <nav className="visitor-contacts" aria-label="Profile links">{contacts.map(link =>
            <a key={link.id} href={link.url} target="_blank" rel="noreferrer"><Link2 size={13} aria-hidden="true" />{link.label}</a>)}</nav>}
        </section>
      </div>
    </div>
  </main>;
}
