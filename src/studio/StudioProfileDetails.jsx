import { lazy, Suspense, useRef, useState } from 'react';
import { ImagePlus, Plus, X } from 'lucide-react';
import useProfileLibrary from '../library/useProfileLibrary.js';
import { resolveLibraryImageAsset } from '../library/resolveLibraryImageAsset.js';
import { BRAND_LIMITS, emptyBrand } from '../profile/identity/domain/profileBrand.js';
import { BrandImage } from '../profile/ProfileCardContent.jsx';

const LibraryPicker = lazy(() => import('../library/ProfileLibraryPicker.jsx'));

const PICK_LABELS = { avatar: 'Choose your profile picture', logo: 'Choose your logo', wordmark: 'Choose your wordmark', elsewhere: 'Choose a picture' };

function ImageChoice({ label, media, onPick, onClear }) {
  return <div className="studio-brand-image">
    <button type="button" className="studio-brand-thumb" onClick={onPick} aria-label={`${media ? 'Change' : 'Choose'} ${label}`}>
      {media ? <BrandImage media={media} /> : <ImagePlus aria-hidden="true" />}
    </button>
    {media && <button type="button" className="studio-brand-remove" onClick={onClear} aria-label={`Remove ${label}`}><X aria-hidden="true" /></button>}
  </div>;
}

// "Your profile": the name, lines and marks visitors see on the profile tile,
// the other names the maker goes by and their other places. Saved with the
// scapes and published with them.
export default function StudioProfileDetails({ store, profileAddress, saved, avatar, reviewAssets, reviewCategories }) {
  const [brand, setBrand] = useState(() => structuredClone(saved || emptyBrand()));
  const [status, setStatus] = useState(''), [error, setError] = useState('');
  const [picking, setPicking] = useState(null);
  const pickTarget = useRef(null);
  const library = useProfileLibrary({ profileAddress, libraryOpen: Boolean(picking), curatedPicker: true, reviewAssets, reviewCategories });
  const edit = change => { setBrand(current => ({ ...current, ...change(current) })); setStatus(''); };
  const setRow = (list, index, change) => edit(current => ({ [list]: current[list].map((row, i) => i === index ? { ...row, ...change } : row) }));
  const removeRow = (list, index) => edit(current => ({ [list]: current[list].filter((_, i) => i !== index) }));
  const setImage = (target, media) => target.list
    ? setRow(target.list, target.index, { image: media }) : edit(() => ({ [target.key]: media }));
  // The profile picture is saved at once; the other details with Save profile.
  const saveAvatar = choice => {
    if (store.updateProfileAvatar(choice) === false) throw new Error('Your profile picture could not be saved.');
    setError(''); setStatus('Profile picture saved. Publish your Profile page to show it to visitors.');
  };
  const pick = target => {
    const request = target; setPicking(request);
    pickTarget.current = { captureTarget: () => ({
      async placeAsset(input, dimensions) {
        try {
          const asset = await resolveLibraryImageAsset(input, dimensions);
          const media = { url: asset.media.url, width: asset.media.width, height: asset.media.height };
          if (request.key === 'avatar') saveAvatar({ stableAssetId: asset.stableAssetId || input.stableAssetId || input.id, media });
          else setImage(request, media);
          setPicking(null); return true;
        } catch (failure) { setError(failure.message); return false; }
      },
    }) };
  };
  const clearAvatar = () => {
    try { saveAvatar(null); } catch (failure) { setError(failure.message); }
  };
  const save = event => {
    event.preventDefault();
    try {
      if (store.updateProfileBrand(brand) === false) throw new Error('Your profile details could not be saved.');
      setError(''); setStatus('Saved. Publish your Profile page to show it to visitors.');
    } catch (failure) { setError(failure.message); setStatus(''); }
  };
  const text = (key, label, max, hint) => <label className="studio-brand-field">
    <span>{label}</span>
    <input value={brand[key]} maxLength={max} placeholder={hint} onChange={event => { const value = event.target.value; edit(() => ({ [key]: value })); }} />
  </label>;
  return <form className="studio-brand" onSubmit={save} aria-labelledby="studio-brand-heading">
    <h3 id="studio-brand-heading">Your profile</h3>
    <p className="studio-brand-note">Shown on your profile tile instead of your Universal Profile's own name. Leave a field empty to use your Universal Profile.</p>
    {text('displayName', 'Display name', BRAND_LIMITS.name, 'Your Universal Profile name')}
    {text('role', 'Role', BRAND_LIMITS.role, 'Artist · Founder')}
    {text('title', 'Title', BRAND_LIMITS.title, 'One line on what you make')}
    <div className="studio-brand-marks">
      <div><span>Profile picture</span><ImageChoice label="profile picture" media={avatar} onPick={() => pick({ key: 'avatar' })} onClear={clearAvatar} />
        <small>{avatar ? 'Only in Inscape; your Universal Profile keeps its own.' : 'Your Universal Profile picture.'}</small></div>
      <div><span>Logo</span><ImageChoice label="logo" media={brand.logo} onPick={() => pick({ key: 'logo' })} onClear={() => setImage({ key: 'logo' }, null)} />
        <small>Small mark on your tile and the browser tab icon.</small></div>
      <div><span>Wordmark</span><ImageChoice label="wordmark" media={brand.wordmark} onPick={() => pick({ key: 'wordmark' })} onClear={() => setImage({ key: 'wordmark' }, null)} />
        <small>Shown instead of your typed name.</small></div>
    </div>
    <fieldset className="studio-brand-list">
      <legend>Also known as</legend>
      {brand.aliases.map((alias, index) => <div key={index} className="studio-brand-row">
        <input aria-label={`Alias ${index + 1} name`} placeholder="Name" value={alias.name} maxLength={BRAND_LIMITS.label}
          onChange={event => setRow('aliases', index, { name: event.target.value })} />
        <input aria-label={`Alias ${index + 1} link`} placeholder="https:// (optional)" value={alias.url}
          onChange={event => setRow('aliases', index, { url: event.target.value })} />
        <button type="button" className="studio-brand-remove" aria-label={`Remove alias ${index + 1}`} onClick={() => removeRow('aliases', index)}><X aria-hidden="true" /></button>
      </div>)}
      {brand.aliases.length < BRAND_LIMITS.items && <button type="button" className="studio-quiet-button"
        onClick={() => edit(current => ({ aliases: [...current.aliases, { name: '', url: '' }] }))}><Plus size={14} aria-hidden="true" />Add a name</button>}
    </fieldset>
    <fieldset className="studio-brand-list">
      <legend>Elsewhere</legend>
      <p className="studio-brand-note">Your other apps, works and collections. Show them on a tile with “Show Elsewhere” on a bento cell.</p>
      {brand.elsewhere.map((place, index) => <div key={index} className="studio-brand-row" data-image="">
        <ImageChoice label={`picture for place ${index + 1}`} media={place.image}
          onPick={() => pick({ list: 'elsewhere', index })} onClear={() => setRow('elsewhere', index, { image: null })} />
        <input aria-label={`Place ${index + 1} name`} placeholder="Name" value={place.name} maxLength={BRAND_LIMITS.label}
          onChange={event => setRow('elsewhere', index, { name: event.target.value })} />
        <input aria-label={`Place ${index + 1} link`} placeholder="https://" value={place.url}
          onChange={event => setRow('elsewhere', index, { url: event.target.value })} />
        <button type="button" className="studio-brand-remove" aria-label={`Remove place ${index + 1}`} onClick={() => removeRow('elsewhere', index)}><X aria-hidden="true" /></button>
      </div>)}
      {brand.elsewhere.length < BRAND_LIMITS.items && <button type="button" className="studio-quiet-button"
        onClick={() => edit(current => ({ elsewhere: [...current.elsewhere, { name: '', url: '', image: null }] }))}><Plus size={14} aria-hidden="true" />Add a place</button>}
    </fieldset>
    {error && <p role="alert" className="studio-brand-error">{error}</p>}
    {status && <p role="status" className="studio-brand-note">{status}</p>}
    <div><button type="submit" className="studio-accent-button">Save profile</button></div>
    {picking && <Suspense fallback={<p role="status">Opening Library…</p>}><LibraryPicker library={library}
      label={PICK_LABELS[picking.key || picking.list]} selectionAction="Use image" placementScope={`profile-brand:${picking.key || `${picking.list}-${picking.index}`}`}
      placementTargetRef={pickTarget} onClose={() => setPicking(null)} selectionEnabled active /></Suspense>}
  </form>;
}
