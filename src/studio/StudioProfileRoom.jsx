import { useState } from 'react';
import { PenLine } from 'lucide-react';
import VisitorLanding from '../profile/VisitorLanding.jsx';
import StudioProfileDetails from './StudioProfileDetails.jsx';
import StudioProfileTiles, { isEmptyTile } from './StudioProfileTiles.jsx';
import useLibraryPicker from './useLibraryPicker.jsx';
import { COMPOSITION_STARTERS } from './composition/compositionStarters.js';

// A ready-made layout drawn as its own little grid of tiles.
function LayoutThumbnail({ starter }) {
  return <span className="studio-layout-thumb" aria-hidden="true"
    style={{ gap: starter.gap ? 2 : 0, padding: starter.padding ? 2 : 0 }}>
    {starter.cells.map(([column, row, columns, rows, role], index) => <i key={index} data-role={role}
      style={{ gridColumn: `${column + 1} / span ${columns}`, gridRow: `${row + 1} / span ${rows}` }} />)}
  </span>;
}

function LayoutChoice({ onApply }) {
  const [error, setError] = useState('');
  const apply = async id => {
    try { await onApply(id); setError(''); } catch (failure) { setError(failure.message); }
  };
  return <section className="studio-profile-step" aria-labelledby="studio-layout-heading">
    <h3 id="studio-layout-heading"><span>2</span>Layout</h3>
    <div className="studio-layouts">
      {COMPOSITION_STARTERS.map(starter => <button key={starter.id} type="button" title={starter.description}
        onClick={() => apply(starter.id)}>
        <LayoutThumbnail starter={starter} />{starter.label}
      </button>)}
    </div>
    <p className="studio-brand-note">Choosing a layout rearranges the page; your works stay.</p>
    {error && <p role="alert" className="studio-brand-error">{error}</p>}
  </section>;
}

// The selected tile is outlined and empty tiles invite a work, drawn over the
// page as visitors see it; visitors never see these marks.
function stageMarks(cells, selected) {
  const at = id => `.studio-profile-stage [data-cell-id="${CSS.escape(id)}"]`;
  return [
    ...cells.filter(isEmptyTile).map(cell => `${at(cell.id)}::after { content: '+'; }`),
    selected ? `${at(selected)}::after { content: ''; border: 3px solid #f08a3c; }` : '',
    selected && cells.some(cell => cell.id === selected && isEmptyTile(cell)) ? `${at(selected)}::after { content: '+'; }` : '',
  ].join('\n');
}

// The Profile room: the Profile page itself, large and as visitors will see
// it, with the steps to make it beside it.
export default function StudioProfileRoom({ landing, snapshot, actions, canCreate, details }) {
  const [selected, setSelected] = useState(null), [pickError, setPickError] = useState('');
  const picker = useLibraryPicker({ profileAddress: details.profileAddress, reviewAssets: details.reviewAssets,
    reviewCategories: details.reviewCategories, onError: setPickError });
  if (!landing) return <section className="studio-scapes-empty" aria-labelledby="studio-profile-heading">
    <h2 id="studio-profile-heading" className="studio-visually-hidden">Profile page</h2>
    <p>Your Profile page is the first thing visitors see: your name, your picture and your works.</p>
    <button type="button" className="studio-accent-button" disabled={!canCreate} onClick={actions.createLanding}>
      Make your Profile page
    </button>
  </section>;
  const entry = snapshot.entries.find(item => item.id === landing.id);
  const cells = entry?.draft.cells || [];
  const cell = cells.find(item => item.id === selected) || null;
  const select = event => {
    const id = event.target.closest('[data-cell-id]')?.dataset.cellId;
    if (id) setSelected(id);
  };
  return <section className="studio-profile-room" aria-labelledby="studio-profile-heading">
    <div className="studio-scapes-bar">
      <h2 id="studio-profile-heading" className="studio-profile-intro">Your Profile page, as visitors will see it.</h2>
      <div className="studio-scapes-tools">
        {landing.draft && <button type="button" className="studio-quiet-button" onClick={() => actions.edit(landing)}>
          <PenLine size={14} aria-hidden="true" />Open in the bento editor</button>}
        {landing.draft && <button type="button" className="studio-accent-button" disabled={!actions.canPublish}
          title={actions.canPublish ? 'Publish your Profile page' : 'Connect this profile to publish'}
          onClick={() => actions.publish([landing.id])}>Publish profile</button>}
      </div>
    </div>
    <div className="studio-profile-layout">
      <div className="studio-profile-stage" data-editable={landing.draft || undefined} onClickCapture={landing.draft ? select : undefined}>
        <style>{stageMarks(cells, cell?.id)}</style>
        {entry && <VisitorLanding snapshot={snapshot} entry={entry} interactive={false} />}
      </div>
      {landing.draft && <div className="studio-profile-steps">
        <StudioProfileDetails {...details} />
        <LayoutChoice onApply={id => actions.editLanding(scope => scope.applyStarter(id, scope.getGeneration()))} />
        <StudioProfileTiles cell={cell} profileAddress={details.profileAddress} picker={picker}
          onEdit={actions.editLanding} onOpenEditor={() => actions.edit(landing)} />
        {pickError && <p role="alert" className="studio-brand-error">{pickError}</p>}
        {picker.element}
      </div>}
    </div>
  </section>;
}
