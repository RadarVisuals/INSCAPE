import { useEffect, useRef, useState } from 'react';
import { MoreVertical, Plus } from 'lucide-react';
import CompositionOverviewPreview from '../gallery/CompositionOverviewPreview.jsx';
import './studioScapes.css';

function statusText(scape) {
  if (scape.landing) return scape.published ? 'Your Profile page' + (scape.draft ? ', with a draft on this device' : '')
    : 'Profile page draft on this device';
  if (scape.published && scape.draft) return 'In Gallery, with a draft on this device';
  return scape.published ? 'In Gallery' : 'Draft on this device';
}

function ScapeMenu({ scape, actions, onClose }) {
  const menu = useRef(null);
  useEffect(() => {
    menu.current?.querySelector('button')?.focus();
    const away = event => {
      if (!menu.current?.parentElement.contains(event.target)) onClose();
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [onClose]);
  const run = action => () => {
    onClose();
    action();
  };
  return (
    <div
      ref={menu}
      className="studio-scape-menu"
      role="menu"
      aria-label={`${scape.name} actions`}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose(true);
        }
      }}
    >
      <button type="button" role="menuitem" onClick={run(() => actions.edit(scape))}>Edit</button>
      <button type="button" role="menuitem" onClick={run(() => actions.view(scape))}>
        {scape.landing ? 'View as visitor' : 'View'}</button>
      {scape.draft && (
        <>
          <button type="button" role="menuitem" onClick={run(() => actions.cameraPoints(scape))}>Camera points</button>
          <button type="button" role="menuitem" disabled={!actions.canPublish} onClick={run(() => actions.publish([scape.id]))}>Publish</button>
          <button type="button" role="menuitem" onClick={run(() => actions.details(scape))}>Rename and describe</button>
          <button type="button" role="menuitem" onClick={run(() => actions.thumbnail(scape))}>Choose thumbnail</button>
        </>
      )}
      <hr />
      {scape.draft && (
        <button type="button" role="menuitem" data-danger onClick={run(() => actions.deleteDraft(scape))}>
          Delete draft
        </button>
      )}
      {scape.published && (
        <button
          type="button"
          role="menuitem"
          data-danger
          disabled={!actions.canRemovePublished}
          title={actions.canRemovePublished ? undefined : 'Gallery could not be checked yet'}
          onClick={run(() => actions.removeFromGallery(scape))}
        >
          {scape.landing ? 'Unpublish Profile page' : 'Remove from Gallery'}
        </button>
      )}
    </div>
  );
}

function ScapeCard({ scape, actions, selecting, selected, onToggle }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef(null);
  const status = statusText(scape);
  return (
    <li className="studio-scape" data-selected={selected || undefined} data-landing={scape.landing || undefined}>
      <button
        type="button"
        className="studio-scape-thumbnail"
        aria-label={selecting ? `Select ${scape.name}` : `Edit ${scape.name}`}
        aria-pressed={selecting ? selected : undefined}
        onClick={() => (selecting ? onToggle(scape.id) : actions.edit(scape))}
      >
        {scape.model.items.length ? (
          <CompositionOverviewPreview model={scape.model} name={scape.name} thumbnail crop={scape.thumbnailCrop} />
        ) : (
          <span className="studio-scape-empty">Empty</span>
        )}
      </button>
      <div className="studio-scape-caption">
        {selecting ? (
          <input
            type="checkbox"
            className="studio-scape-check"
            aria-label={`Select ${scape.name}`}
            checked={selected}
            onChange={() => onToggle(scape.id)}
          />
        ) : (
          <span
            className="studio-scape-status"
            data-published={scape.published || undefined}
            role="img"
            aria-label={status}
            title={status}
          />
        )}
        <span className="studio-scape-name" title={scape.name}>{scape.name}</span>
        {scape.landing && <span className="studio-scape-tag">Profile page</span>}
        {!selecting && (
          <div className="studio-scape-more">
            <button
              ref={menuButton}
              type="button"
              aria-label={`More actions for ${scape.name}`}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(open => !open)}
            >
              <MoreVertical size={16} aria-hidden="true" />
            </button>
            {menuOpen && (
              <ScapeMenu
                scape={scape}
                actions={actions}
                onClose={returnFocus => {
                  setMenuOpen(false);
                  if (returnFocus) menuButton.current?.focus();
                }}
              />
            )}
          </div>
        )}
      </div>
    </li>
  );
}

// The Scapes room of the Studio: every scape once, drafts and published together.
const filters = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'gallery', label: 'In Gallery', test: scape => scape.published },
  { key: 'drafts', label: 'Drafts', test: scape => scape.draft },
];

export default function StudioScapes({ scapes: allScapes, actions, canCreate, onNew, onReview }) {
  const [filter, setFilter] = useState('all');
  const scapes = allScapes.filter(filters.find(item => item.key === filter).test);
  const [selecting, setSelecting] = useState(false);
  const [chosen, setChosen] = useState([]);
  const chosenScapes = scapes.filter(scape => chosen.includes(scape.id));
  const draftIds = chosenScapes.filter(scape => scape.draft).map(scape => scape.id);
  const galleryIds = chosenScapes.filter(scape => scape.published).map(scape => scape.id);
  const toggle = id =>
    setChosen(current => (current.includes(id) ? current.filter(value => value !== id) : [...current, id]));
  const stopSelecting = () => {
    setSelecting(false);
    setChosen([]);
  };
  return (
    <section className="studio-scapes" aria-labelledby="studio-scapes-heading">
      <div className="studio-scapes-bar">
        <h2 id="studio-scapes-heading" className="studio-visually-hidden">Scapes</h2>
        <div className="studio-filter" role="group" aria-label="Show">
          {filters.map(item => (
            <button key={item.key} type="button" aria-pressed={filter === item.key}
              onClick={() => { setFilter(item.key); setChosen([]); }}>
              {item.label} <span>{allScapes.filter(item.test).length}</span>
            </button>
          ))}
        </div>
        <div className="studio-scapes-tools">
          {allScapes.length > 0 && (
            <button type="button" className="studio-quiet-button" aria-pressed={selecting}
              onClick={() => (selecting ? stopSelecting() : setSelecting(true))}>
              {selecting ? 'Done' : 'Select'}
            </button>
          )}
          {allScapes.some(scape => scape.draft) && (
            <button type="button" className="studio-quiet-button" disabled={!actions.canPublish}
              title={actions.canPublish ? 'Publish changed scapes to your Gallery' : 'Connect this profile to publish'}
              onClick={() => actions.publish()}>
              Publish
            </button>
          )}
          {!allScapes.some(scape => scape.landing) && (
            <button type="button" className="studio-quiet-button" disabled={!canCreate}
              title="A bento with your profile card that visitors see first" onClick={actions.createLanding}>
              Make your Profile page
            </button>
          )}
          <button type="button" className="studio-accent-button" disabled={!canCreate} onClick={onNew}>
            <Plus size={16} aria-hidden="true" />
            New scape
          </button>
        </div>
      </div>
      {scapes.length ? (
        <ul className="studio-scapes-grid" data-selecting={selecting || undefined}>
          {scapes.map(scape => (
            <ScapeCard key={scape.id} scape={scape} actions={actions} selecting={selecting}
              selected={chosen.includes(scape.id)} onToggle={toggle} />
          ))}
        </ul>
      ) : (
        <div className="studio-scapes-empty">
          <p>
            {filter === 'all'
              ? 'Nothing here yet. A scape starts as an empty canvas you fill from your library.'
              : filter === 'drafts'
                ? 'No drafts on this device. Everything you made is in your Gallery.'
                : 'Nothing in your Gallery yet. Publish a draft to show it here.'}
          </p>
        </div>
      )}
      {selecting && (
        <div className="studio-selection-bar" role="group" aria-label="Selected scapes">
          <span role="status">
            {chosen.length ? `${chosen.length} selected` : 'Choose scapes'}
          </span>
          <button type="button" className="studio-quiet-button" disabled={!draftIds.length || !actions.canPublish}
            onClick={() => { actions.publish(draftIds); stopSelecting(); }}>
            Publish {draftIds.length || ''}
          </button>
          <button type="button" className="studio-quiet-button" disabled={!draftIds.length}
            onClick={event => onReview('drafts', draftIds, event.currentTarget, stopSelecting)}>
            Delete {draftIds.length || ''} {draftIds.length === 1 ? 'draft' : 'drafts'}
          </button>
          <button type="button" className="studio-quiet-button" data-danger
            disabled={!galleryIds.length || !actions.canRemovePublished}
            onClick={event => onReview('gallery', galleryIds, event.currentTarget, stopSelecting)}>
            Remove {galleryIds.length || ''} from Gallery
          </button>
        </div>
      )}
    </section>
  );
}
