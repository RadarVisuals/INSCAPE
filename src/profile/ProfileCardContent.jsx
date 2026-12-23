import { createContext } from 'react';
import { ArrowUpRight, Dribbble, Facebook, Github, Instagram, Link2, Linkedin, Music, Twitch, UserRound, Youtube }
  from 'lucide-react';
import ProfileAvatar from './ProfileAvatar.jsx';
import { useProfileIdentity } from './identity/state/useProfileIdentity.js';
import { shortProfileAddress } from './identity/domain/profileIdentity.js';
import { useTransparentInset } from './brandImageTrim.js';
import FounderMark from './founder/FounderMark.jsx';
import { inscapeDesignation } from './identity/productionIdentityDossierViewModel.js';

// The profile model a page already built, so a bento card shows exactly the
// card the Profile page shows.
export const ProfileCardModel = createContext(null);

// A picture chosen in Inscape replaces the Universal Profile's own picture.
export const inscapeAvatarUrl = model => model?.profile?.avatarProvenance?.startsWith('INSCAPE_') ? model.profile.avatarUrl : null;

export function ProfileCardPortrait({ identity, model }) {
  const { officialProfile } = model;
  const chosen = inscapeAvatarUrl(model);
  const fallback = chosen || (identity?.status === 'RESOLVED' ? identity.avatarUrl : officialProfile.avatarUrl);
  return <span className="visitor-portrait">
    <ProfileAvatar candidates={chosen ? undefined : identity?.profileImageCandidates} url={fallback} alt={officialProfile.name}
      fallback={<UserRound aria-hidden="true" />} />
  </span>;
}

const brandCandidates = media => [{ kind: 'URL', url: media.url, width: media.width, height: media.height }];

// A logo, wordmark or other picture the maker chose, sized to where it shows.
export function BrandImage({ media, alt = '', className }) {
  const inset = useTransparentInset(media.url);
  const style = inset ? { '--brand-trim': `inset(${inset})` } : undefined;
  return <span className={className} style={style}>
    <ProfileAvatar candidates={brandCandidates(media)} url={media.url} alt={alt} />
  </span>;
}

function Aliases({ aliases, links }) {
  return aliases.map((alias, index) => <span key={index}>
    {index > 0 && ', '}{alias.url && links ? <a href={alias.url} target="_blank" rel="noreferrer">{alias.name}</a> : alias.name}
  </span>);
}

// What the back of a card holds: the maker's other, linked profiles and
// where else to find them. Null when there is nothing to put there.
export function cardBack(model, personas = []) {
  const contacts = model.links.filter(link => link.kind === 'AUTHORED');
  const elsewhere = model.brand?.elsewhere || [];
  return personas.length || contacts.length || elsewhere.length ? { personas, contacts, elsewhere } : null;
}

// A link's own mark where it is a known place, else a plain link.
const PLACES = [
  [/(^|\.)(x|twitter)\.com$/u, XMark], [/(^|\.)instagram\.com$/u, Instagram],
  [/(^|\.)youtube\.com$|^youtu\.be$/u, Youtube],
  [/(^|\.)github\.com$/u, Github], [/(^|\.)linkedin\.com$/u, Linkedin], [/(^|\.)facebook\.com$/u, Facebook],
  [/(^|\.)twitch\.tv$/u, Twitch], [/(^|\.)dribbble\.com$/u, Dribbble], [/(^|\.)(soundcloud|spotify|bandcamp)\.com$/u, Music],
];
function LinkMark({ url }) {
  let host = '';
  try { host = new URL(url).hostname.replace(/^www\./u, ''); } catch { /* not a full address */ }
  const Mark = PLACES.find(([pattern]) => pattern.test(host))?.[1] || Link2;
  return <Mark aria-hidden="true" />;
}
function XMark(props) {
  return <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
    <path d="M17.8 3h3.1l-6.8 7.8L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.3-8.3L2 3h6.3l4.4 5.8L17.8 3Zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5Z" />
  </svg>;
}

function PersonaRow({ address, onShow, links }) {
  const identity = useProfileIdentity(address);
  const name = identity?.name || shortProfileAddress(address);
  return <li><button type="button" disabled={!links} onClick={onShow}>
    <span className="visitor-card-back-image"><ProfileAvatar candidates={identity?.profileImageCandidates}
      url={identity?.avatarUrl} alt="" fallback={<UserRound aria-hidden="true" />} /></span>{name}</button></li>;
}

// The back of the card: the maker's other profiles, each shown on this card
// with a tap, and their links and other places.
export function ProfileCardBack({ back, links }) {
  const item = (url, body) => links && url
    ? <a href={url} target="_blank" rel="noreferrer">{body}</a> : <span>{body}</span>;
  const empty = !back.personas.length && !back.contacts.length && !back.elsewhere.length;
  return <section className="visitor-card-back" aria-label="Also known as and links">
    {empty && <p className="visitor-card-back-empty">Your links and other places show here.
      Add them in Studio, Profile page.</p>}
    {back.personas.length > 0 && <div><h3>Also known as</h3><ul>{back.personas.map(persona =>
      <PersonaRow key={persona.address} {...persona} links={links} />)}</ul></div>}
    {back.contacts.length > 0 && <div><h3>Links</h3><ul>{back.contacts.map(link =>
      <li key={link.id}>{item(link.url, <><LinkMark url={link.url} />{link.label}</>)}</li>)}</ul></div>}
    {back.elsewhere.length > 0 && <div><h3>Elsewhere</h3><ul>{back.elsewhere.map((spot, index) =>
      <li key={index}>{item(spot.url, <>{spot.image
        ? <BrandImage media={spot.image} className="visitor-card-back-image" />
        : <ArrowUpRight aria-hidden="true" />}{spot.name}</>)}</li>)}</ul></div>}
  </section>;
}

// The name the maker gave their card in Inscape, else their Universal Profile's.
export function profileCardName(model) {
  return model?.brand?.displayName || model?.officialProfile?.name || '';
}

// Portrait, name, role, statement, tags, facts and links: the one profile card.
// With `flip`, the card's back holds the maker's links, and Also known as
// is left out: the back lists the maker's linked profiles instead.
// `founder` false leaves a founder's mark off.
export default function ProfileCardContent({ model, identity, Heading = 'h1', headingId, links = true, portrait = true,
  flip = false, founder = true }) {
  const { authoredProfile, profile } = model;
  const brand = model.brand;
  const name = profileCardName(model);
  const role = brand?.role || authoredProfile.title;
  const paragraphs = (profile.description || '').split(/\n\s*\n/u).map(p => p.trim()).filter(Boolean);
  const contacts = links ? model.links.filter(link => link.kind === 'AUTHORED') : [];
  const designation = founder && (model.designation || inscapeDesignation(model.address));
  return <div className="visitor-profile-body">
    {portrait && <ProfileCardPortrait key={model.address} identity={identity} model={model} />}
    <section className="visitor-copy">
      <header>
        <div className="visitor-name">
          {brand?.logo && <BrandImage media={brand.logo} className="visitor-logo" />}
          <Heading id={headingId}>{brand?.wordmark ? <BrandImage media={brand.wordmark} alt={name} className="visitor-wordmark" /> : name}</Heading>
        </div>
        {designation && <FounderMark key={model.address} title={designation.title} />}
        {role && <p className="visitor-role">{role}</p>}
        {brand?.title && <p className="visitor-title">{brand.title}</p>}
      </header>
      {paragraphs.length > 0 && <div className="visitor-statement">{paragraphs.map((p, i) => <p key={i}>{p}</p>)}</div>}
      {profile.tags.length > 0 && <ul className="visitor-tags" aria-label="Disciplines">
        {profile.tags.map(tag => <li key={tag}>{tag}</li>)}</ul>}
      {model.card?.fields?.length > 0 && <dl className="visitor-profile-facts">{model.card.fields.map(field =>
        <div key={field.id}><dt>{field.label}</dt><dd>{field.type === 'list' ? field.value.join(' · ') : field.value}</dd></div>)}
      </dl>}
      {!flip && contacts.length > 0 && <nav className="visitor-contacts" aria-label="Profile links">{contacts.map(link =>
        <a key={link.id} href={link.url} target="_blank" rel="noreferrer"><Link2 size={13} aria-hidden="true" />{link.label}</a>)}
      </nav>}
      {/* Who else the maker is: a footnote under the rest. */}
      {!flip && brand?.aliases.length > 0 && <p className="visitor-aliases">
        <span className="visitor-aliases-label">Also known as </span><Aliases aliases={brand.aliases} links={links} /></p>}
    </section>
  </div>;
}

// The maker's other places: apps, works and collections, each with a link and
// an optional picture. With none yet, only the maker sees how to add them.
export function ElsewhereContent({ model, links = true }) {
  const items = model.brand?.elsewhere || [];
  if (!items.length && links) return null;
  return <section className="visitor-elsewhere" aria-label="Elsewhere">
    <h2>Elsewhere</h2>
    {items.length ? <ul>{items.map((item, index) => {
      const body = <>{item.image ? <BrandImage media={item.image} className="visitor-elsewhere-image" />
        : <span className="visitor-elsewhere-image" aria-hidden="true"><Link2 /></span>}<span>{item.name}</span></>;
      return <li key={index}>{links ? <a href={item.url} target="_blank" rel="noreferrer">{body}</a> : <span>{body}</span>}</li>;
    })}</ul> : <p>Add your other places in Studio, Profile page.</p>}
  </section>;
}
