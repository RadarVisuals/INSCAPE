import { useEffect, useId, useState } from 'react';
import { slideOf, slideIndex, slideCount, swipeOffsets, showingPageHolds } from './cellSlides.js';
import LayerThumbnail from '../editor/LayerThumbnail.jsx';
import { Lock, LockOpen, Eye, EyeOff, Image, Type, Link2, CornerDownRight, Grid2X2, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useEditorCells, editorCellStructureActions } from './EditorCellsContext.jsx';
import { useSpaceView } from '../editor/SpaceViewContext.js';
import { EditorSelectMenu } from '../editor/EditorWorkspaceControls.jsx';
import { layerIds } from '../saving/domain/artworkLayers.js';
import { compositionModuleWindow, compositionModuleSizeReason, phoneNeighbour } from './compositionEditorDocument.js';
import { compositionCellSizeControl } from './compositionCellSizing.js';
import EditorCellPositionControls from './EditorCellPositionControls.jsx';
import CellNumber from './CellNumber.jsx';
import CompositionCellReadingControls from './CompositionCellReadingControls.jsx';
import { ProfilePictureControls } from './ProfileTileControls.jsx';
import { CardBack, CardFront, CardLook, IndexLook } from './ProfileCardPanel.jsx';
import { detailsSources } from './nftDetails.js';
import { cellScape } from '../../publication/domain/compositionLinks.js';
import ScapeTileColor from './ScapeTileColor.jsx';
import { placeableScapes } from './scapeTiles.js';
import { isProfilePage } from './profilePage.js';
import { namedRecords } from './cellNames.js';
import { editArtworkLayers } from '../saving/artworkLayerSession.js';
import { canHaveDoor } from '../../profile/doors.js';
import MakeDoor from './MakeDoor.jsx';

export default function EditorCellInspector({ record, change, disabled, historyBlocked, section, fill, appearance, effects, failure, innerLines, requestedSection, request }) {
  const context = useEditorCells(), view = useSpaceView(), tabsId = useId();
  const [tab, setTab] = useState('Cell'), [ratio, setRatio] = useState(null), [error, setError] = useState('');
  useEffect(() => { if (['Cell', 'Contents', 'Color', 'FX'].includes(requestedSection)) setTab(requestedSection === 'Contents' ? 'Contents' : 'Cell'); }, [requestedSection, request]);
  const cell = context.cells.find(item => item.id === record.id), composition = context.store.getComposition();
  // Undo/delete can remove the cell before its registered inspector source is
  // replaced. The next source will render the Shape inspector or empty state.
  if (!cell) return null;
  const frame = compositionModuleWindow(composition, cell.id), records = namedRecords(view.content, context.scapeSnapshot.entries);
  const blocked = disabled || historyBlocked || Object.keys(view.transforms).length > 0;
  const run = (action, args) => {
    if (blocked) return;
    try { context.store.editBento(action, args, context.store.getGeneration(), view.getPresentation()); setError(''); return true; }
    catch (failure) { setError(failure.message); }
  };
  const size = (axis, label) => {
    const control = compositionCellSizeControl(composition, cell.id, axis), key = axis === 'x' ? 'width' : 'height';
    return <CellNumber prefix={label} label={`Cell ${key}`} value={frame[key]} min={control?.min || frame[key]} max={control?.max || frame[key]}
      disabled={blocked || !control} title={control ? 'Moves the line this cell shares with its neighbour' : 'This side is the outer edge of the Grid'}
      onChange={value => run('cellSize', [cell.id, { [key]: value, ...(ratio ? axis === 'x' ? { height: Math.round(value / ratio) } : { width: Math.round(value * ratio) } : {}) }])} />;
  };
  // A details cell describes the work in another cell; it starts with a
  // strips cell if there is one, made to be read beside one, else the first.
  const sources = detailsSources(composition, cell.id);
  const cellName = id => records.find(item => item.id === id)?.name || 'Cell';
  const showDetails = () => sources.length ? run('cellDetails', [cell.id, (sources.find(item => item.strips) || sources[0]).id])
    : setError('Put a work in another cell first; this cell then shows its details.');
  const scape = cellScape(composition, cell);
  const scapeEntry = scape && context.scapeSnapshot.entries.find(item => item.id === scape.source.compositionId);
  const scapeDraft = scapeEntry?.draft;
  const folder = scape && cell.scapeWork;
  // A scape tile covers the cell, its fill and outline included; the tile has its own colour.
  const menu = Boolean(context.doors) && cell.tile === 'profile';
  const colour = scape ? <ScapeTileColor key={cell.id} inspector cell={cell} disabled={blocked} change={color => run('cellScapeColor', [cell.id, color])} /> : fill;
  const profilePage = isProfilePage(context.store.getCompositionId());
  const outlook = !scape && appearance;
  const showScape = () => {
    const [first] = placeableScapes(context.store).filter(item => !item.reason);
    if (first) run('cellScape', [cell.id, first.id]);
    else setError('Make another scape in Studio first; this cell can then show it.');
  };
  const selectMember = id => { if (cell.slides) context.store.showSlide(cell.id, slideOf(cell, id)); context.store.setEditingCell(cell.id); view.selectLayers([id], false, null); };
  const members = <div className="space-inspector-members">{layerIds(view.layers).filter(id => cell.members.includes(id)).reverse().map(id => {
    const member = records.find(item => item.id === id), hidden = view.editorHiddenIds.includes(id), locked = cell.lockedMembers?.includes(id) || false;
    return <div key={id}><button type="button" className="space-inspector-member" aria-label={`Select ${member?.name || 'Untitled'}`} onClick={() => selectMember(id)}><LayerThumbnail items={[member]} /><span>{member?.name || 'Untitled'}</span></button>
      {cell.slides && <select aria-label={`Slide for ${member?.name || 'layer'}`} value={slideOf(cell, id)} disabled={blocked || locked}
        onChange={event => run('slides', [cell.id, 'assign', Number(event.target.value), id])}>
        {Array.from({ length: slideCount(cell) }, (_, i) => <option key={i} value={i}>Slide {i + 1}</option>)}</select>}
      <button type="button" className="space-inspector-icon" disabled={blocked} aria-label={`${locked ? 'Unlock' : 'Lock'} ${member?.name || 'layer'}`} aria-pressed={locked}
        onClick={() => { try { context.store.setArtworkLocks([id], !locked); setError(''); } catch (failure) { setError(failure.message); } }}>{locked ? <Lock /> : <LockOpen />}</button>
      <button type="button" className="space-inspector-icon" aria-label={`${hidden ? 'Show' : 'Hide'} ${member?.name || 'layer'} in editor`} aria-pressed={hidden}
        title="Show or hide while editing; publication stays unchanged" onClick={() => view.setEditorHiddenIds(current => hidden ? current.filter(item => item !== id) : [...current, id])}>{hidden ? <EyeOff /> : <Eye />}</button></div>;
  })}{!cell.members.length && <p className="space-inspector-muted">No content yet.</p>}</div>;
  const effectsSection = section('FX', <>{effects}<label className="space-inspector-check"><input type="checkbox" checked={cell.grainOverContent !== false} disabled={blocked}
        onChange={event => run('cellGrain', [cell.id, event.target.checked])} />Grain over entire cell</label></>, 'Effects');
  const half = cell.mobile.columns === 1, neighbour = half && phoneNeighbour(composition, cell.id);
  const phoneWidth = <>
    <label className="space-inspector-check"><input type="checkbox" checked={half} disabled={blocked}
      onChange={event => run('cellPhoneHalf', [cell.id, event.target.checked])} />Half width on phone</label>
    {half && <p className="space-inspector-muted">{neighbour ? `On a phone it stands beside “${cellName(neighbour)}”.`
      : 'It keeps the full width until the cell before or after it on a phone is half width too.'}</p>}
  </>;
  const gridSection = section('Grid', <><button type="button" className="workflow-tactile-control space-inspector-full" onClick={() => context.openSettings(cell.id)}><Grid2X2 />Scape settings</button>
        {innerLines ? <details className="space-inspector-inline"><summary><SlidersHorizontal />Inner-line style</summary>{innerLines}</details>
          : !context.onProfile && <button type="button" className="workflow-tactile-control space-inspector-full"
            onClick={() => context.openSettings(cell.id)}><SlidersHorizontal />Enable inner lines</button>}</>, 'Grid');
  // What lies on the card from before it took no works. Visitors see it, and here the card can cover it.
  const removeMembers = () => {
    try {
      editArtworkLayers(context.store, view.profileAddress, { type: 'delete', ids: cell.members }, context.store.getGeneration(), view.getPresentation());
      setError('');
    } catch (failure) { setError(failure.message); }
  };
  const onTop = cell.tile && cell.members.length > 0 && section('On top', <>
    <p className="space-inspector-muted">Visitors see this in the same cell. In the editor it can be hidden behind {cell.tile === 'profile' ? 'your card' : 'your profile'}.</p>
    {members}
    <button type="button" className="workflow-tactile-control space-inspector-full" disabled={blocked}
      title="Works stay in your Library. Undo brings everything back." onClick={removeMembers}><Trash2 />Take {cell.members.length === 1 ? 'it' : 'all'} off this cell</button>
  </>, 'Also in this cell', true);
  const saveIdentity = change => {
    if (blocked) return;
    try { context.store.editIdentity(change); setError(''); }
    catch (failure) { setError(failure.message); }
  };
  const card = { cell, context, store: context.store, address: view.profileAddress, disabled: blocked, save: saveIdentity,
    onLayout: change => run('cellProfileLayout', [cell.id, change]) };
  // A newcomer sees what the cell shows, its colour and its corners; the rest waits under More.
  const cellTab = <>
    {!menu && <div className="space-inspector-row" title="One cell can show each part of your profile"><span>Shows</span>
      <select aria-label="Profile tile in this cell" value={cell.tile || (folder ? 'folder' : scape ? 'scape' : cell.details ? 'details' : cell.strips ? 'strips' : '')} disabled={blocked}
        onChange={event => event.target.value === 'details' ? showDetails() : event.target.value === 'scape' ? showScape()
          : event.target.value === 'strips' ? run('cellStrips', [cell.id, true])
            : run('cellTile', [cell.id, event.target.value || null])}>
        <option value="">Work</option>
        {folder && <option value="folder">A folder</option>}
        <option value="scape">A scape</option>
        <option value="strips">Works as strips</option>
        <option value="details">Work details</option>
        <option value="picture">Profile picture</option>
        <option value="profile">Your card</option>
        <option value="elsewhere">Elsewhere</option>
      </select></div>}
    {scape && !folder && <div className="space-inspector-row" title="Visitors click the cell to open this scape"><span>Scape</span>
      <select aria-label="Scape in this cell" value={scape.source.compositionId} disabled={blocked}
        onChange={event => run('cellScape', [cell.id, event.target.value])}>
        {placeableScapes(context.store).map(item => <option key={item.id} value={item.id} disabled={Boolean(item.reason)}>{item.name}</option>)}
      </select></div>}
    {folder && <p className="space-inspector-muted">{canHaveDoor(scapeDraft)
      ? `Visitors click this tile and go into “${scapeEntry?.name}”. Its works are in the strip under the page; double-click the tile to arrange them.`
      : `“${scapeEntry?.name}” lost its menu, the way back for visitors. Double-click the tile to open it, and it gets one again.`}</p>}
    {scape && !folder && profilePage && <MakeDoor key={scape.source.compositionId} scape={context.store.readComposition(scape.source.compositionId)} disabled={blocked}
        onMake={options => context.store.placeDoor(cell.id, scape.source.compositionId, context.store.getGeneration(), view.getPresentation(), options)} />}
    {cell.details && section('Work details', <div className="space-inspector-row"
      title="Shows the name, story and traits of the work in that cell, and follows it when it swipes"><span>Of</span>
      <select aria-label="Cell whose work this cell describes" value={cell.details} disabled={blocked}
        onChange={event => run('cellDetails', [cell.id, event.target.value])}>
        {!sources.some(item => item.id === cell.details) && <option value={cell.details}>Choose a cell</option>}
        {sources.map(item => <option key={item.id} value={item.id}>{cellName(item.id)}</option>)}
      </select></div>, 'Work details', true)}
    {cell.strips && <p className="space-inspector-muted">Every work in this cell shows as a thin strip. Visitors point at one to open it;
      the small info mark on it lays its details over the strips.</p>}
    {onTop}
    {cell.tile === 'picture' && section('Profile picture', <ProfilePictureControls cell={cell} store={context.store} disabled={blocked}
      onChange={change => run('cellPicture', [cell.id, change])} />, 'Profile picture', true)}
    {cell.tile === 'profile' && <>
      {menu ? <>
        <p className="space-inspector-muted">In a folder your card is the menu: an arrow back to your Profile page, and every folder on it.
          Visitors click to go there; here a double-click does.</p>
        {section('Background', <><IndexLook {...card} cardLayout={context.doors.cardLayout} />
          <p className="space-inspector-muted">For the menu in every folder.</p></>, 'Background', true)}
      </> : <>
        {section('Front', <CardFront {...card} />, 'Front', true)}
        {section('Look', <CardLook {...card} />, 'Look', true)}
        {section('Back', <CardBack {...card} />, 'Back')}
      </>}
      {!menu && <button type="button" className="workflow-tactile-control space-inspector-full" disabled={blocked}
        title="Your name and picture stay at the top left. You can put the card back in any empty cell."
        onClick={() => run('cellTile', [cell.id, null])}><Trash2 />Remove card from page</button>}
    </>}
    {colour}
    <div className="space-inspector-row"><span>Radius</span><CellNumber label="Cell corner radius (px)" prefix="" value={cell.radius || 0} max={160} disabled={blocked} onChange={value => run('cellRadius', [cell.id, value])} /></div>
    {section('More', <>
    <div className="space-inspector-row"><span>Name</span><input aria-label="Cell name" key={record.name} defaultValue={record.name} maxLength={48} disabled={blocked}
      onBlur={event => { const name = event.target.value.trim(); if (name && name !== record.name) change({ name }); else event.target.value = record.name; }}
      onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); if (event.key === 'Escape') { event.currentTarget.value = record.name; event.currentTarget.blur(); } }} /></div>
    <div className="space-inspector-row"><span>Size</span><div className="space-inspector-fields">{size('x', 'W')}
      <button type="button" className="workflow-tactile-control" aria-label="Keep cell proportions" aria-pressed={Boolean(ratio)} title={ratio ? 'Unlink width and height' : 'Link width and height'}
        disabled={blocked || !compositionCellSizeControl(composition, cell.id, 'x') || !compositionCellSizeControl(composition, cell.id, 'y')} onClick={() => setRatio(ratio ? null : frame.width / frame.height)}><Link2 /></button>{size('y', 'H')}</div></div>
    <p className="space-inspector-muted">Resizing moves a shared line: the neighbour gives or takes the space.</p>
    <label className="space-inspector-check"><input type="checkbox" checked={cell.clipContent !== false} disabled={blocked} onChange={event => run('cellClip', [cell.id, event.target.checked])} />Clip content</label>
      {context.cells.length > 1 && phoneWidth}
      {outlook}
    {section('Structure', <div className="space-inspector-actions">{editorCellStructureActions(context.store, cell.id, view).map(action =>
      <EditorSelectMenu key={action.id} flat compact palette="editor" className="workflow-tactile-control" label={action.label} triggerPrefix="Merge" defaultValue="" value=""
        disabled={blocked} options={action.children.map(item => ({ value: item.id, label: item.label, disabled: item.disabled, reason: item.reason }))}
        onChange={id => { try { action.children.find(item => item.id === id)?.run(); setError(''); } catch (failure) { setError(failure.message); } }} />)}</div>, 'Structure')}
      {section('Responsive', <CompositionCellReadingControls cell={cell} disabled={blocked}
        onChange={enabled => run('cellSingleLine', [cell.id, enabled])} />, 'Responsive reading')}
      {effectsSection}{gridSection}
      {!menu && <label className="space-inspector-check"><input type="checkbox" checked={record.visibility === 'PUBLIC'} disabled={blocked}
        onChange={event => change({ visibility: event.target.checked ? 'PUBLIC' : 'PRIVATE' })} />Include in publication</label>}
    </>, 'More', requestedSection === 'FX')}
  </>;
  const peers = context.cells.filter(other => cell.swipeLink && other.id !== cell.id && other.swipeLink === cell.swipeLink);
  const choices = Array.from({ length: slideCount(cell) }, (_, i) => <option key={i} value={i}>Slide {i + 1}</option>);
  const contentsTab = <>
    {!cell.strips && !scape && (!cell.tile || cell.slides) && section('Slides', <fieldset disabled={blocked} className="cell-slide-settings">
      {cell.slides && <label>Editing <select aria-label="Editing slide" value={slideIndex(cell, context.slidePositions)}
        onChange={event => context.store.showSlide(cell.id, Number(event.target.value))}>{choices}</select></label>}
      <div className="cell-slide-actions">
        <button type="button" className="workflow-tactile-control" disabled={slideCount(cell) >= 32}
          onClick={() => { if (run('slides', [cell.id, 'add'])) context.store.showSlide(cell.id, slideCount(cell)); }}>Add slide</button>
        <button type="button" className="workflow-tactile-control" disabled={slideCount(cell) >= 32}
          title={peers.length ? 'Duplicate this slide in all linked cells' : 'Duplicate the current slide'}
          onClick={() => {
            const index = slideIndex(cell, context.slidePositions);
            if (run('duplicateSlide', [cell.id, index])) context.store.showSlide(cell.id, index + 1);
          }}>Duplicate slide</button>
      </div>
      {cell.slides && <button type="button" className="workflow-tactile-control"
        title={[cell, ...peers].some(item => showingPageHolds(item, context.slidePositions)) ? 'The works on this slide are deleted too. Undo brings them back.' : undefined}
        onClick={() => { try { context.removePage(cell.id, slideIndex(cell, context.slidePositions)); setError(''); } catch (failure) { setError(failure.message); } }}>Remove this slide</button>}
      {cell.slides && <label>Swipe to advance <select value={cell.swipeDirection || 'left'}
        onChange={event => run('slides', [cell.id, 'direction', event.target.value])}>
        {Object.keys(swipeOffsets).map(dir => <option key={dir} value={dir}>{dir[0].toUpperCase() + dir.slice(1)}</option>)}</select></label>}
      {context.cells.length > 1 && <label>Link swiping with <select value="" onChange={event => run('slides', [cell.id, 'link', event.target.value])}>
        <option value="">Choose cell…</option>{context.cells.filter(other => other.id !== cell.id && !peers.some(peer => peer.id === other.id)).map(other =>
          <option key={other.id} value={other.id}>{records.find(item => item.id === other.id)?.name || 'Cell'}</option>)}</select></label>}
      {peers.length > 0 && <><span>Linked to {peers.map(other => records.find(item => item.id === other.id)?.name || 'Cell').join(', ')}</span>
        <button type="button" className="workflow-tactile-control" onClick={() => run('slides', [cell.id, 'unlink'])}>Unlink this cell</button></>}
    </fieldset>, 'Cell slides', true)}
    {section('Members', <>{members}{!cell.tile && <div className="space-inspector-actions">
      <button type="button" className="workflow-tactile-control" disabled={blocked || Boolean(scape) || Boolean(compositionModuleSizeReason('text:new', frame))} onClick={() => context.addText(cell.id)}><Type />Text</button>
      <button type="button" className="workflow-tactile-control" disabled={blocked || Boolean(scape) || Boolean(compositionModuleSizeReason('image:new', frame))} onClick={() => context.addImage(cell.id)}><Image />Image</button>
    </div>}<button type="button" className="workflow-tactile-control space-inspector-full" disabled={!cell.members.length} onClick={() => { context.store.setEditingCell(cell.id); view.selectLayers(cell.members, false, null); }}><CornerDownRight />Select contents</button></>, 'Layers in this cell', true)}
  </>;
  // The card holds nothing of its own to list, so it has one tab.
  const tabs = cell.tile && !cell.members.length && !cell.slides ? ['Cell'] : ['Cell', 'Contents'], shownTab = tabs.includes(tab) ? tab : 'Cell';
  return <>
    <div className="space-inspector-tabs" role="tablist" aria-label="Cell settings">{tabs.map(name => <button type="button" key={name} id={`${tabsId}-${name}`} aria-controls={`${tabsId}-panel`} role="tab" aria-selected={shownTab === name} tabIndex={shownTab === name ? 0 : -1}
      onKeyDown={event => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) { event.preventDefault(); const next = tabs.length < 2 || event.key === 'Home' ? 'Cell' : event.key === 'End' ? 'Contents' : shownTab === 'Cell' ? 'Contents' : 'Cell'; setTab(next); document.getElementById(`${tabsId}-${next}`)?.focus(); } }} onClick={() => setTab(name)}>{name}</button>)}</div>
    <div key={shownTab} className="space-inspector-cell-panel" role="tabpanel" id={`${tabsId}-panel`} aria-labelledby={`${tabsId}-${shownTab}`}>
      {cell.members.length > 0 && <EditorCellPositionControls cellId={cell.id} disabled={blocked} showPadding={shownTab === 'Contents'} />}
      {shownTab === 'Cell' ? cellTab : contentsTab}
      {shownTab === 'Contents' && <>{section('Color', <>{colour}{outlook}</>, 'Cell appearance')}{effectsSection}{gridSection}</>}
      {(error || failure) && <div className="space-inspector-cell-errors">
        {[error, failure].filter(Boolean).map(message => <p key={message} role="alert">{message}</p>)}</div>}
    </div>
  </>;
}
