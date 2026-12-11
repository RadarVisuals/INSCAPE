import { useState } from 'react';
import { ImagePlus, Link2, PenLine, UserRound, Shapes } from 'lucide-react';
import { addImageModule } from './image/imageModuleSession.js';
import { resolveImageLibraryArtwork } from './image/imageLibraryArtwork.js';
import { compositionModuleWindow } from './composition/compositionEditorDocument.js';

export const isEmptyTile = cell => !cell.members.length && !cell.profileCard && !cell.elsewhere && !cell.content;

// Step 3, "Tiles": what the tile selected on the page shows. A work from the
// Library (a second work becomes a second page), the profile, Elsewhere or a
// link. Text and everything else stays in the bento editor.
export default function StudioProfileTiles({ cell, profileAddress, picker, onEdit, onOpenEditor }) {
  const [link, setLink] = useState(cell?.href || ''), [error, setError] = useState('');
  const [shownFor, setShownFor] = useState(cell?.id);
  if (cell?.id !== shownFor) { setShownFor(cell?.id); setLink(cell?.href || ''); setError(''); }
  const run = async change => {
    try { await onEdit(change); setError(''); } catch (failure) { setError(failure.message); }
  };
  const bento = (action, args) => run(scope => scope.editBento(action, args, scope.getGeneration()));
  const addWork = () => picker.open(cell.members.length ? 'Choose another work' : 'Choose a work', (_asset, input, dimensions) =>
    onEdit(async scope => {
      const artwork = await resolveImageLibraryArtwork(input, dimensions, true);
      const frame = compositionModuleWindow(scope.getComposition(), cell.id);
      if (!frame) throw new Error('This tile is no longer on the page.');
      return Boolean(addImageModule(scope, profileAddress, { cellId: cell.id, artwork,
        position: { left: frame.left, top: frame.top }, size: { width: Math.round(frame.width), height: Math.round(frame.height) } }));
    }));
  return <section className="studio-profile-step" aria-labelledby="studio-tiles-heading">
    <h3 id="studio-tiles-heading"><span>3</span>Tiles</h3>
    {!cell ? <p className="studio-brand-note">Click a tile on your page to choose what it shows.</p> : <>
      <div className="studio-tile-actions">
        <button type="button" className="studio-quiet-button" onClick={addWork}>
          <ImagePlus size={14} aria-hidden="true" />{cell.members.length ? 'Add another work (new page)' : 'Add a work'}</button>
        {!cell.profileCard && <button type="button" className="studio-quiet-button" onClick={() => bento('cellProfileCard', [cell.id, true])}>
          <UserRound size={14} aria-hidden="true" />Show your profile here</button>}
        {!cell.elsewhere && <button type="button" className="studio-quiet-button" onClick={() => bento('cellElsewhere', [cell.id, true])}>
          <Shapes size={14} aria-hidden="true" />Show Elsewhere here</button>}
        {(cell.profileCard || cell.elsewhere) && <button type="button" className="studio-quiet-button"
          onClick={() => bento(cell.profileCard ? 'cellProfileCard' : 'cellElsewhere', [cell.id, false])}>Make this tile empty</button>}
      </div>
      <form className="studio-tile-link" onSubmit={event => { event.preventDefault(); bento('cellHref', [cell.id, link.trim()]); }}>
        <Link2 size={14} aria-hidden="true" />
        <input aria-label="Tile link" placeholder="Link the whole tile (https://…)" value={link} onChange={event => setLink(event.target.value)} />
        <button type="submit" className="studio-quiet-button">{link.trim() || !cell.href ? 'Link' : 'Remove link'}</button>
      </form>
      <p className="studio-brand-note">Empty tiles show as open space in the tile's colour.</p>
      <button type="button" className="studio-text-button" onClick={onOpenEditor}>
        <PenLine size={14} aria-hidden="true" />Text, pages, colours and sizes: open in the bento editor</button>
    </>}
    {error && <p role="alert" className="studio-brand-error">{error}</p>}
  </section>;
}
