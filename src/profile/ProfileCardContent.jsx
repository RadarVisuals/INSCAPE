import { createContext } from 'react';
import { ArrowUpRight, Link2, UserRound } from 'lucide-react';
import ProfileAvatar from './ProfileAvatar.jsx';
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

// What the back of a card holds: who else the maker is and where else to
// find them. Null when there is nothing to put there.
export function cardBack(model) {
  const aliases = model.brand?.aliases || [];
  const contacts = model.links.filter(link => link.kind === 'AUTHORED');
  const elsewhere = model.brand?.elsewhere || [];
  return aliases.length || contacts.length || elsewhere.length ? { aliases, contacts, elsewhere } : null;
}

// The back of the card: who else the maker is and where else to find them.
export function ProfileCardBack({ back, links }) {
  const item = (url, body) => links && url
    ? <a href={url} target="_blank" rel="noreferrer">{body}</a> : <span>{body}</span>;
  return <section className="visitor-card-back" aria-label="Also known as and links">
    {back.aliases.length > 0 && <div><h3>Also known as</h3>
      <p><Aliases aliases={back.aliases} links={links} /></p></div>}
    {back.contacts.length > 0 && <div><h3>Links</h3><ul>{back.contacts.map(link =>
      <li key={link.id}>{item(link.url, <><Link2 aria-hidden="true" />{link.label}</>)}</li>)}</ul></div>}
    {back.elsewhere.length > 0 && <div><h3>Elsewhere</h3><ul>{back.elsewhere.map((spot, index) =>
      <li key={index}>{item(spot.url, <>{spot.image
        ? <BrandImage media={spot.image} className="visitor-card-back-image" />
        : <ArrowUpRight aria-hidden="true" />}{spot.name}</>)}</li>)}</ul></div>}
  </section>;
}

// Portrait, name, role, statement, tags, facts and links: the one profile card.
// With `flip`, the maker's aliases and links are left for the back of the card.
export default function ProfileCardContent({ model, identity, Heading = 'h1', headingId, links = true, portrait = true,
  flip = false }) {
  const { officialProfile, authoredProfile, profile } = model;
  const brand = model.brand;
  const name = brand?.displayName || officialProfile.name;
  const role = brand?.role || authoredProfile.title;
  const paragraphs = (profile.description || '').split(/\n\s*\n/u).map(p => p.trim()).filter(Boolean);
  const contacts = links ? model.links.filter(link => link.kind === 'AUTHORED') : [];
  const designation = model.designation || inscapeDesignation(model.address);
  const back = flip ? cardBack(model) : null;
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
      {!back && contacts.length > 0 && <nav className="visitor-contacts" aria-label="Profile links">{contacts.map(link =>
        <a key={link.id} href={link.url} target="_blank" rel="noreferrer"><Link2 size={13} aria-hidden="true" />{link.label}</a>)}
      </nav>}
      {/* Who else the maker is: a footnote under the rest. */}
      {!back && brand?.aliases.length > 0 && <p className="visitor-aliases">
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
    })}</ul> : <p>Add your other places in Studio, Profile.</p>}
  </section>;
}
