import { useState } from 'react';
import { ImagePlus, Plus, X } from 'lucide-react';
import { BRAND_LIMITS, emptyBrand } from '../profile/identity/domain/profileBrand.js';
import { BrandImage } from '../profile/ProfileCardContent.jsx';
import useLibraryPicker from './useLibraryPicker.jsx';

function ImageChoice({ label, media, onPick, onClear }) {
  return <div className="studio-brand-image">
    <button type="button" className="studio-brand-thumb" onClick={onPick} aria-label={`${media ? 'Change' : 'Choose'} ${label}`}>
      {media ? <BrandImage media={media} /> : <ImagePlus aria-hidden="true" />}
    </button>
    {media && <button type="button" className="studio-brand-remove" onClick={onClear} aria-label={`Remove ${label}`}>
      <X aria-hidden="true" /></button>}
  </div>;
}

const mediaOf = asset => ({ url: asset.media.url, width: asset.media.width, height: asset.media.height });

// Step 1, "You": the picture, name, lines and marks visitors see on the
// profile tile, the other names the maker goes by and their other places.
// Every change is kept as soon as a field is left or a picture chosen.
export default function StudioProfileDetails({ store, profileAddress, saved, avatar, reviewAssets, reviewCategories }) {
  const [brand, setBrand] = useState(() => structuredClone(saved || emptyBrand()));
  const [status, setStatus] = useState(''), [error, setError] = useState('');
  const picker = useLibraryPicker({ profileAddress, reviewAssets, reviewCategories, onError: setError });
  const report = (work, done) => {
    try { work(); setError(''); setStatus(done); } catch (failure) { setError(failure.message); setStatus(''); }
  };
  const keep = next => report(() => {
    if (store.updateProfileBrand(next) === false) throw new Error('Your profile details could not be saved.');
  }, 'Saved on this device. Publish to show it to visitors.');
  // Typing changes the form; leaving a field keeps it.
  const edit = change => setBrand(current => ({ ...current, ...change(current) }));
  // Pictures and removed rows are kept at once.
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
  const text = (key, label, max, hint) => <label className="studio-brand-field">
    <span>{label}</span>
    <input value={brand[key]} maxLength={max} placeholder={hint}
      onChange={event => { const value = event.target.value; edit(() => ({ [key]: value })); }} />
  </label>;
  return <form className="studio-brand" aria-labelledby="studio-brand-heading"
    onSubmit={event => { event.preventDefault(); keep(brand); }}
    onBlur={event => { if (event.target.matches('input')) keep(brand); }}>
    <h3 id="studio-brand-heading"><span>1</span>You</h3>
    <div className="studio-brand-marks">
      <div><span>Picture</span>
        <ImageChoice label="profile picture" media={avatar} onPick={pickAvatar} onClear={() => saveAvatar(null)} />
        <small>{avatar ? 'Only in Inscape.' : 'From your Universal Profile.'}</small></div>
      <div><span>Logo</span>
        <ImageChoice label="logo" media={brand.logo} onPick={() => pickImage('Choose your logo', logo => ({ logo }))}
          onClear={() => change(() => ({ logo: null }))} />
        <small>Also the browser tab icon.</small></div>
      <div><span>Wordmark</span>
        <ImageChoice label="wordmark" media={brand.wordmark} onPick={() => pickImage('Choose your wordmark', wordmark => ({ wordmark }))}
          onClear={() => change(() => ({ wordmark: null }))} />
        <small>Replaces your typed name.</small></div>
    </div>
    {text('displayName', 'Name', BRAND_LIMITS.name, 'Your Universal Profile name')}
    {text('role', 'Role', BRAND_LIMITS.role, 'Artist · Founder')}
    {text('title', 'One line', BRAND_LIMITS.title, 'What you make, in one line')}
    <details className="studio-brand-more">
      <summary>Other names and places</summary>
      <fieldset className="studio-brand-list">
        <legend>Also known as</legend>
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
        <p className="studio-brand-note">Your other apps, works and collections, for an Elsewhere tile.</p>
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
  </form>;
}
