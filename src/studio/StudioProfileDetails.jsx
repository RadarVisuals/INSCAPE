import { keptAvatarMedia } from '../publication/domain/assetReference.js';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, Plus, X } from 'lucide-react';
import { BRAND_LIMITS, cleanBrand, DEFAULT_CARD, emptyBrand, OWN_PAIR, PICTURE_COLOUR, shownCard } from '../profile/identity/domain/profileBrand.js';
import { useShownPageColours } from '../app/theme/interfaceTheme.js';
import { hasOwnBranding, inscapeDesignation, shownPageColours } from '../profile/identity/ownBranding.js';
import { useProfileIdentity } from '../profile/identity/state/useProfileIdentity.js';
import { useLightPicture } from '../profile/brandImageTrim.js';
import { BrandImage } from '../profile/ProfileCardContent.jsx';
import { profileTileLayout, showsFounderCard } from './composition/profileTileLayout.js';
import StudioCardPreview, { profileTileOf } from './StudioCardPreview.jsx';
import PageColourChoice from './PageColourChoice.jsx';
import useLibraryPicker from './useLibraryPicker.jsx';

const TYPING_PAUSE = 500;

function ImageChoice({ label, media, onPick, onClear }) {
  // A white logo would be lost on a light thumbnail.
  const light = useLightPicture(media?.url);
  return <div className="studio-brand-image">
    <button type="button" className="studio-brand-thumb" data-dark={light || undefined} onClick={onPick}
      aria-label={`${media ? 'Change' : 'Choose'} ${label}`}>
      {media ? <BrandImage media={media} /> : <ImagePlus aria-hidden="true" />}
    </button>
    {media && <button type="button" className="studio-brand-remove" onClick={onClear} aria-label={`Remove ${label}`}>
      <X aria-hidden="true" /></button>}
  </div>;
}

function Choice({ label, value, options, onChange }) {
  return <div className="studio-brand-choice" role="group" aria-label={label}>
    {options.map(option => <button key={option.value} type="button" className="studio-quiet-button"
      aria-pressed={value === option.value} onClick={() => onChange(option.value)}>{option.label}</button>)}
  </div>;
}

const mediaOf = asset => ({ url: asset.media.url, width: asset.media.width, height: asset.media.height });
const tagList = typed => typed.split(',').map(tag => tag.trim()).filter(Boolean);
const wordsOf = presentation => ({
  about: presentation.bio.mode === 'inscape' ? presentation.bio.customText : '',
  tags: presentation.tags.additional.join(', '),
});

// The Profile tab: the card as it stands on the page beside everything that
// makes it: who you are, its colour and movement, and what is on its back.
// Every change is kept as soon as a field is left, typing pauses or a picture
// is chosen, also when the whole room is left with the cursor still in a field.
// `side` stands under the card, `children` under the fields.
export default function StudioProfileDetails({ store, profileAddress, page, saved: presentation, reviewAssets, reviewCategories,
  side, children }) {
  const saved = presentation.brand;
  const avatar = keptAvatarMedia(presentation.avatar);
  const ownBranding = hasOwnBranding(profileAddress);
  const official = useProfileIdentity(profileAddress);
  const [brand, setBrand] = useState(() => structuredClone(saved || emptyBrand()));
  const [words, setWords] = useState(() => wordsOf(presentation));
  // The wordmark put aside for the typed name, to come back to.
  const [lastWordmark, setLastWordmark] = useState(brand.wordmark);
  const [status, setStatus] = useState(''), [error, setError] = useState('');
  const picker = useLibraryPicker({ profileAddress, reviewAssets, reviewCategories, onError: setError });
  const report = (work, done) => {
    try { work(); setError(''); setStatus(done); } catch (failure) { setError(failure.message); setStatus(''); }
  };
  const typed = useRef(false);
  const keep = next => report(() => {
    typed.current = false;
    // First, so that a row that is not finished yet does not hold it back.
    const before = wordsOf(presentation);
    if ((words.about !== before.about || words.tags !== before.tags)
      && store.updateProfileWords({ about: words.about, tags: tagList(words.tags) }) === false) {
      throw new Error('Your text could not be saved.');
    }
    if (store.updateProfileBrand(next) === false) throw new Error('Your profile details could not be saved.');
  }, 'Saved on this device. Publish to show it to visitors.');
  const edit = change => {
    typed.current = true;
    setBrand(current => ({ ...current, ...change(current) }));
  };
  const leave = useRef(null);
  useLayoutEffect(() => { leave.current = () => { if (typed.current) keep(brand); }; });
  useEffect(() => {
    // A page that closes can be gone before its last save is stored.
    const paused = setTimeout(() => {
      if (!typed.current) return;
      try { cleanBrand(brand); } catch { return; } // Not finished: its message can wait until the field is left.
      leave.current();
    }, TYPING_PAUSE);
    return () => clearTimeout(paused);
  }, [brand, words]);
  useLayoutEffect(() => {
    // Before editing access is given up (ProfileEditingBoundary).
    const left = () => leave.current();
    window.addEventListener('pagehide', left, true);
    return () => { window.removeEventListener('pagehide', left, true); left(); };
  }, []);
  // Pictures, choices and removed rows are kept at once.
  const change = changeOf => {
    const next = { ...brand, ...changeOf(brand) };
    setBrand(next);
    keep(next);
  };
  const setRow = (list, index, values) => ({ [list]: brand[list].map((row, i) => i === index ? { ...row, ...values } : row) });
  const editRow = (list, index, values) => edit(() => setRow(list, index, values));
  const removeRow = (list, index) => change(current => ({ [list]: current[list].filter((_, i) => i !== index) }));
  const pickImage = (label, apply) => picker.open(label, asset => change(() => apply(mediaOf(asset))));
  const saveAvatar = choice => report(() => {
    if (store.updateProfileAvatar(choice) === false) throw new Error('Your profile picture could not be saved.');
  }, 'Profile picture saved on this device. Publish to show it to visitors.');
  const pickAvatar = () => picker.open('Choose your profile picture', (asset, input) =>
    saveAvatar({ stableAssetId: asset.stableAssetId || input.stableAssetId || input.id, media: mediaOf(asset) }));
  const pickWordmark = () => pickImage('Choose your wordmark', wordmark => {
    setLastWordmark(wordmark);
    return { wordmark };
  });
  const showName = kind => {
    if (kind === 'typed') change(() => ({ wordmark: null }));
    else if (lastWordmark) change(() => ({ wordmark: lastWordmark }));
    else pickWordmark();
  };

  // The card as typed so far. A row that is not finished yet stays off it.
  const shown = useMemo(() => {
    const tags = tagList(words.tags);
    let clean = saved;
    try { clean = cleanBrand(brand); } catch { /* not finished */ }
    return {
      ...presentation,
      ...(clean && { brand: clean }),
      bio: words.about.trim() ? { mode: 'inscape', customText: words.about.replace(/\s+/gu, ' ') } : { mode: 'official', customText: '' },
      tags: { includeOfficial: !tags.length, additional: tags },
    };
  }, [presentation, saved, brand, words]);

  const tile = profileTileOf(page);
  const plain = !showsFounderCard(tile ? profileTileLayout(tile) : undefined);
  const founderCard = Boolean(inscapeDesignation(profileAddress)) && !plain;
  const card = shownCard(brand.card) || (plain ? { ...DEFAULT_CARD, look: 'still' } : DEFAULT_CARD);
  const setCard = values => change(() => ({ card: { ...card, ...values } }));

  const pageColours = shownPageColours(profileAddress, brand);
  useShownPageColours(pageColours);

  const text = (key, label, max, hint) => <label className="studio-brand-field">
    <span>{label}</span>
    <input value={brand[key]} maxLength={max} placeholder={hint}
      onChange={event => { const value = event.target.value; edit(() => ({ [key]: value })); }} />
  </label>;
  const editWords = values => {
    typed.current = true;
    setWords(current => ({ ...current, ...values }));
  };

  return <div className="studio-profile-layout">
    <div className="studio-profile-side">
      <StudioCardPreview page={page} profileAddress={profileAddress} identityPresentation={shown} />
      {side}
    </div>
    <div className="studio-profile-panels">
      <form className="studio-brand" aria-label="Your profile"
        onSubmit={event => { event.preventDefault(); keep(brand); }}
        onBlur={event => { if (event.target.matches('input, textarea')) keep(brand); }}>
        <h3>You</h3>
        <div className="studio-brand-marks">
          <div><span>Picture</span>
            <ImageChoice label="profile picture" media={avatar} onPick={pickAvatar} onClear={() => saveAvatar(null)} />
            <small>{avatar ? 'Only in Inscape.' : 'From your Universal Profile.'}</small></div>
          {ownBranding && <div><span>Logo</span>
            <ImageChoice label="logo" media={brand.logo} onPick={() => pickImage('Choose your logo', logo => ({ logo }))}
              onClear={() => change(() => ({ logo: null }))} />
            <small>Above your name, and the browser tab icon.</small></div>}
        </div>
        {ownBranding && <div className="studio-brand-field">
          <span>Your name on the card</span>
          <Choice label="Your name on the card" value={brand.wordmark ? 'wordmark' : 'typed'} onChange={showName}
            options={[{ value: 'typed', label: 'Typed name' }, { value: 'wordmark', label: 'Wordmark picture' }]} />
        </div>}
        {!ownBranding && (brand.logo || brand.wordmark) && <p className="studio-brand-note">
          Your page shows your picture and typed name. Your saved logo and wordmark are kept, but don’t show.</p>}
        {ownBranding && brand.wordmark && <div className="studio-brand-wordmark">
          <ImageChoice label="wordmark" media={brand.wordmark} onPick={pickWordmark} onClear={() => showName('typed')} />
          <small>Your card shows this picture. The name below is still used in the header and for people who listen to the page.</small>
        </div>}
        {text('displayName', 'Name', BRAND_LIMITS.name, official?.name || 'Your Universal Profile name')}
        {text('role', 'Role', BRAND_LIMITS.role, 'Artist · Founder')}
        {text('title', 'One line', BRAND_LIMITS.title, 'What you make, in one line')}
        <label className="studio-brand-field">
          <span>About</span>
          <textarea rows={4} maxLength={480} value={words.about} placeholder={official?.description || 'A few sentences about you'}
            onChange={event => editWords({ about: event.target.value })} />
          {!words.about && official?.description && <small>Now the text of your Universal Profile. Type here to use your own.</small>}
        </label>
        <label className="studio-brand-field">
          <span>Tags</span>
          <input value={words.tags} placeholder={official?.tags?.join(', ') || 'Painting, Sound, Code'}
            onChange={event => editWords({ tags: event.target.value })} />
          <small>{!words.tags && official?.tags?.length ? 'Now the tags of your Universal Profile. ' : ''}Put a comma between them.</small>
        </label>

        <h3>Your card</h3>
        {founderCard
          ? <p className="studio-brand-note">Your founder background is on. Choose its look, the gradient included, and its
            colours on the profile tile in the editor.</p>
          : <>
            <p className="studio-brand-note">Two colours, slowly moving behind your words.</p>
            <Choice label="Movement" value={card.look} onChange={look => setCard({ look })}
              options={[{ value: 'gradient', label: 'Gradient' }, { value: 'still', label: 'Still' }]} />
            {card.look === 'gradient' && <div className="studio-brand-colour">
              <Choice label="Colours" value={card.colour === PICTURE_COLOUR ? 'picture' : 'own'}
                onChange={kind => setCard(kind === 'picture' ? { colour: PICTURE_COLOUR, second: undefined } : OWN_PAIR)}
                options={[{ value: 'picture', label: 'From your picture' }, { value: 'own', label: 'Own colours' }]} />
              {card.colour !== PICTURE_COLOUR && [['colour', 'First colour'], ['second', 'Second colour']].map(([key, label]) =>
                <input key={key} type="color" aria-label={label} title={label} value={card[key]}
                  onChange={event => { const value = event.target.value; edit(() => ({ card: { ...card, [key]: value } })); }} />)}
            </div>}
          </>}

        <h3>Your colours</h3>
        <p className="studio-brand-note">For your page and for all of Studio. You see them at once, visitors after you publish.</p>
        <PageColourChoice colours={pageColours} free={ownBranding} onChange={colours => change(() => ({ colours }))}
          onSlide={colours => edit(() => ({ colours }))} />
        <details className="studio-brand-more">
          <summary>On the back: other names and places</summary>
          <fieldset className="studio-brand-list">
            <legend>Also known as</legend>
            <p className="studio-brand-note">Names without a Universal Profile of their own.</p>
            {brand.aliases.map((alias, index) => <div key={index} className="studio-brand-row">
              <input aria-label={`Alias ${index + 1} name`} placeholder="Name" value={alias.name} maxLength={BRAND_LIMITS.label}
                onChange={event => editRow('aliases', index, { name: event.target.value })} />
              <input aria-label={`Alias ${index + 1} link`} placeholder="Link (optional)" value={alias.url}
                onChange={event => editRow('aliases', index, { url: event.target.value })} />
              <button type="button" className="studio-brand-remove" aria-label={`Remove alias ${index + 1}`}
                onClick={() => removeRow('aliases', index)}><X aria-hidden="true" /></button>
            </div>)}
            {brand.aliases.length < BRAND_LIMITS.items && <button type="button" className="studio-quiet-button"
              onClick={() => edit(current => ({ aliases: [...current.aliases, { name: '', url: '' }] }))}>
              <Plus size={14} aria-hidden="true" />Add a name</button>}
          </fieldset>
          <fieldset className="studio-brand-list">
            <legend>Elsewhere</legend>
            <p className="studio-brand-note">Your other apps, works and collections. An Elsewhere tile shows them too.</p>
            {brand.elsewhere.map((place, index) => <div key={index} className="studio-brand-row" data-image="">
              <ImageChoice label={`picture for place ${index + 1}`} media={place.image}
                onPick={() => pickImage('Choose a picture', image => setRow('elsewhere', index, { image }))}
                onClear={() => change(() => setRow('elsewhere', index, { image: null }))} />
              <input aria-label={`Place ${index + 1} name`} placeholder="Name" value={place.name} maxLength={BRAND_LIMITS.label}
                onChange={event => editRow('elsewhere', index, { name: event.target.value })} />
              <input aria-label={`Place ${index + 1} link`} placeholder="Link" value={place.url}
                onChange={event => editRow('elsewhere', index, { url: event.target.value })} />
              <button type="button" className="studio-brand-remove" aria-label={`Remove place ${index + 1}`}
                onClick={() => removeRow('elsewhere', index)}><X aria-hidden="true" /></button>
            </div>)}
            {brand.elsewhere.length < BRAND_LIMITS.items && <button type="button" className="studio-quiet-button"
              onClick={() => edit(current => ({ elsewhere: [...current.elsewhere, { name: '', url: '', image: null }] }))}>
              <Plus size={14} aria-hidden="true" />Add a place</button>}
          </fieldset>
        </details>
        {error && <p role="alert" className="studio-brand-error">{error}</p>}
        {status && <p role="status" className="studio-brand-note">{status}</p>}
        {picker.element}
      </form>
      {children}
    </div>
  </div>;
}
