import { keptAvatarMedia } from '../../publication/domain/assetReference.js';
import { useState } from 'react';
import { Eye, EyeOff, ImagePlus, Plus, X } from 'lucide-react';
import { BRAND_LIMITS, DEFAULT_CARD, emptyBrand, PICTURE_COLOUR } from '../../profile/identity/domain/profileBrand.js';
import { CARD_TEXTS, withBrand } from '../../profile/identity/domain/identityEdits.js';
import { hasOwnBranding, inscapeDesignation } from '../../profile/identity/ownBranding.js';
import { useProfileIdentity } from '../../profile/identity/state/useProfileIdentity.js';
import { useLightPicture } from '../../profile/brandImageTrim.js';
import { BrandImage } from '../../profile/ProfileCardContent.jsx';
import { EditorSelectMenu } from '../editor/EditorWorkspaceControls.jsx';
import { withCardPicture } from './cardPictures.js';
import FounderCardControls from './FounderCardControls.jsx';
import { founderLookOf, profileTileLayout, showsFounderCard, showsText } from './profileTileLayout.js';
import './profileCardPanel.css';

const TEXTS = [
  { field: 'name', label: 'Name' },
  { field: 'role', label: 'Role' },
  { field: 'title', label: 'One line' },
  { field: 'about', label: 'About', official: 'description' },
  { field: 'tags', label: 'Tags', official: 'tags' },
];
const MOVEMENTS = [
  { value: 'contours', label: 'Contour lines' },
  { value: 'still', label: 'None' },
];
const LINE_COLOURS = [
  { value: 'picture', label: 'From picture' },
  { value: 'own', label: 'Own' },
];
const FIRST_COLOUR = '#7a5cff';

function PictureRow({ label, note, media, disabled, onPick, onClear }) {
  // A white logo would be lost on a light ground.
  const light = useLightPicture(media?.url);
  return <div className="card-part">
    <button type="button" className="card-part-name" disabled={disabled} onClick={onPick}
      aria-label={`${media ? 'Change' : 'Choose'} ${label.toLowerCase()}`}>
      <span>{label}</span>
      <small>{note}</small>
      <span className="card-part-picture" data-dark={light || undefined}>
        {media ? <BrandImage media={media} /> : <ImagePlus aria-hidden="true" />}
      </span>
    </button>
    {media && <button type="button" className="space-inspector-icon" disabled={disabled} onClick={onClear}
      aria-label={`Remove ${label.toLowerCase()}`} title="Remove"><X /></button>}
  </div>;
}

// A text is typed on the card; here it opens there, or is hidden.
function TextRow({ label, note, shown, disabled, onOpen, onToggle }) {
  return <div className="card-part" data-hidden={!shown || undefined}>
    <button type="button" className="card-part-name" disabled={disabled} onClick={onOpen} title={`Type on the card: ${label}`}>
      <span>{label}</span>
      <small>{shown ? note : 'Not on your card'}</small>
    </button>
    {onToggle && <button type="button" className="space-inspector-icon" disabled={disabled} aria-pressed={!shown}
      aria-label={`${shown ? 'Hide' : 'Show'} ${label.toLowerCase()}`} title={shown ? 'Hide' : 'Show'} onClick={onToggle}>
      {shown ? <Eye /> : <EyeOff />}</button>}
  </div>;
}

export function CardFront({ cell, context, address, disabled, save, onLayout }) {
  const identity = context.store.getComposition().identityPresentation;
  const { pickCardPicture, setCardField } = context;
  const official = useProfileIdentity(address);
  const brand = identity.brand || emptyBrand();
  const layout = profileTileLayout(cell);
  const ownBranding = hasOwnBranding(address);
  const picture = kind => ({ disabled, onPick: () => pickCardPicture(kind),
    onClear: () => save(presentation => withCardPicture(presentation, kind, null)) });
  const noteOf = ({ field, official: source }) => {
    if (CARD_TEXTS[field].typed(identity)) return '';
    if (field === 'name' || source && official?.[source]?.length) return 'From your Universal Profile';
    return 'Empty';
  };
  const open = field => {
    if (!showsText(layout, field)) onLayout({ [field]: true });
    setCardField({ cellId: cell.id, field });
  };
  return <div className="card-parts">
    <p className="space-inspector-muted">Click a text on your card to change it. This changes your card in Inscape,
      not your Universal Profile.</p>
    {ownBranding && <PictureRow label="Logo" note="" media={brand.logo} {...picture('logo')} />}
    <PictureRow label="Picture" note="Beside your name, top left" media={keptAvatarMedia(identity.avatar)} {...picture('avatar')} />
    {ownBranding && <PictureRow label="Name as a picture" note="" media={brand.wordmark} {...picture('wordmark')} />}
    {TEXTS.filter(({ field }) => field !== 'name' || !(ownBranding && brand.wordmark)).map(text =>
      <TextRow key={text.field} label={text.label} note={noteOf(text)} disabled={disabled}
        shown={showsText(layout, text.field)} onOpen={() => open(text.field)}
        onToggle={text.field === 'name' ? undefined : () => onLayout({ [text.field]: !showsText(layout, text.field) })} />)}
  </div>;
}

export function CardLook({ cell, store, address, disabled, save, onLayout }) {
  const { brand } = store.getComposition().identityPresentation;
  return <CardGroundControls layout={profileTileLayout(cell)} card={brand?.card} {...{ store, address, disabled }} emblem onLayout={onLayout}
    onCard={card => save(presentation => withBrand(presentation, { card }))} />;
}

// The background of the index in every folder: that of the card, or its own.
export function IndexLook({ cardLayout, store, address, disabled, save }) {
  const { brand } = store.getComposition().identityPresentation, own = brand?.index;
  const keep = index => save(presentation => withBrand(presentation, { index }));
  const change = part => keep({ ...own, ...part });
  return <>
    <label className="space-inspector-check"><input type="checkbox" checked={!own} disabled={disabled}
      onChange={event => keep(event.target.checked ? null : { ...founderLookOf(cardLayout), ...(brand?.card && { card: brand.card }) })} />
      Same as your profile card</label>
    {own && <CardGroundControls layout={own} card={own.card} {...{ store, address, disabled }} onLayout={change} onCard={card => change({ card })} />}
  </>;
}

// What moves behind the words: a founder's own background, or the quiet
// contour lines every maker has.
function CardGroundControls({ layout, card: chosen, store, address, disabled, emblem = false, onLayout, onCard }) {
  const founder = Boolean(inscapeDesignation(address));
  const plain = founder && !showsFounderCard(layout);
  const card = chosen || (plain ? { ...DEFAULT_CARD, look: 'still' } : DEFAULT_CARD);
  const setCard = change => onCard({ ...card, ...change });
  const own = card.colour !== PICTURE_COLOUR;
  return <div className="profile-tile-controls">
    {founder && <FounderCardControls layout={layout} store={store} disabled={disabled} emblem={emblem} onChange={onLayout} />}
    {(!founder || plain) && <>
      <div className="space-inspector-row"><span>Movement</span>
        <EditorSelectMenu flat compact palette="editor" className="workflow-tactile-control" label="Movement behind your card"
          value={card.look} options={MOVEMENTS} disabled={disabled} onChange={look => setCard({ look })} /></div>
      {card.look === 'contours' && <div className="space-inspector-row"><span>Lines</span>
        <EditorSelectMenu flat compact palette="editor" className="workflow-tactile-control" label="Colour of the lines"
          value={own ? 'own' : 'picture'} options={LINE_COLOURS} disabled={disabled}
          onChange={kind => setCard({ colour: kind === 'own' ? FIRST_COLOUR : PICTURE_COLOUR })} /></div>}
      {card.look === 'contours' && own && <div className="space-inspector-row"><span>Own colour</span>
        <input type="color" aria-label="Own colour of the lines" value={card.colour} disabled={disabled}
          onFocus={() => store.beginHistoryGroup()} onBlur={() => store.endHistoryGroup()}
          onChange={event => setCard({ colour: event.target.value })} /></div>}
    </>}
  </div>;
}

const NEW_ROW = {
  aliases: { name: '', url: '' },
  elsewhere: { name: '', url: '', image: null },
};

// A row that is not finished yet stays here; the rows are saved once all of
// them are right.
function BackList({ list, title, note, linkHint, add, store, disabled, save }) {
  const saved = store.getComposition().identityPresentation.brand?.[list] || [];
  const [typed, setTyped] = useState(null);
  const [problem, setProblem] = useState('');
  const rows = typed || saved;
  const change = (next, finished = false) => {
    setTyped(next);
    try {
      const probe = withBrand(store.getComposition().identityPresentation, { [list]: next });
      setProblem('');
      save(presentation => withBrand(presentation, { [list]: probe.brand[list] }));
      if (finished) setTyped(null);
    } catch (failure) { if (finished) setProblem(failure.message); }
  };
  const edit = (index, values) => change(rows.map((row, i) => (i === index ? { ...row, ...values } : row)));
  const empty = row => !row.name.trim() && !row.url.trim();
  const leave = event => {
    store.endHistoryGroup();
    if (!typed || event.currentTarget.contains(event.relatedTarget)) return;
    change(rows.filter(row => !empty(row)), true);
  };
  return <fieldset className="card-back-list" disabled={disabled} onFocus={() => store.beginHistoryGroup()} onBlur={leave}>
    <legend>{title}</legend>
    <p className="space-inspector-muted">{note}</p>
    {rows.map((row, index) => <div key={index} className="card-back-row">
      <input aria-label={`${title} ${index + 1}: name`} placeholder="Name" value={row.name} maxLength={BRAND_LIMITS.label}
        onChange={event => edit(index, { name: event.target.value })} />
      <input aria-label={`${title} ${index + 1}: link`} placeholder={linkHint} value={row.url}
        onChange={event => edit(index, { url: event.target.value })} />
      <button type="button" className="space-inspector-icon" aria-label={`Remove ${row.name || 'this row'}`} title="Remove"
        onClick={() => change(rows.filter((_, i) => i !== index), true)}><X /></button>
    </div>)}
    {rows.length < BRAND_LIMITS.items && <button type="button" className="workflow-tactile-control space-inspector-full"
      onClick={() => setTyped([...rows, NEW_ROW[list]])}><Plus />{add}</button>}
    {problem && <p role="alert">{problem}</p>}
  </fieldset>;
}

export function CardBack({ context, disabled, save }) {
  const shared = { store: context.store, disabled, save };
  return <div className="card-back">
    <BackList {...shared} list="aliases" title="Other names" add="Add a name" linkHint="Link (optional)"
      note="Names without a Universal Profile of their own." />
    <BackList {...shared} list="elsewhere" title="Other places" add="Add a place" linkHint="Link"
      note="Your other apps, works and collections." />
    <button type="button" className="workflow-tactile-control space-inspector-full" onClick={() => context.openSettings()}>
      Link another Universal Profile</button>
  </div>;
}
