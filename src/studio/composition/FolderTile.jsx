import { assetPictureUrl } from '../../artwork/livePictures.js';
import { useRef, useState } from 'react';
import { FolderOpen, PencilLine, Plus, Trash2, X } from 'lucide-react';
import { worksLabel } from '../../profile/doors.js';
import { librarySourceLabel } from '../../library/librarySourceLabel.js';
import { ImageSample } from '../editor/LayerThumbnail.jsx';
import { CompositionImage } from './CompositionImage.jsx';
import { doorSize } from './ScapeTile.jsx';
import { MAX_FOLDER_WORKS } from './folderWorks.js';
import './folderTile.css';

const nameOf = work => librarySourceLabel(work.artwork.asset) || 'Untitled';

// A folder while its works are being picked: the first one on the tile already.
export function FolderPreview({ picked, label }) {
  const [first] = picked;
  return <div className="composition-door" style={{ '--door-size': doorSize(label) }}>
    {first.artwork && <CompositionImage record={{ id: 'image:picked', name: 'Image', artwork: first.artwork }} decorative />}
    <p className="composition-door-name"><small>{worksLabel(picked.length)}</small></p>
  </div>;
}

// The name of a folder, typed on its tile. Enter or a press elsewhere keeps it,
// Escape leaves it as it was.
export function FolderName({ name, fontSize, onSave, onClose }) {
  const kept = useRef(false);
  const keep = event => {
    if (kept.current) return;
    kept.current = true;
    const typed = event.currentTarget.value.trim();
    if (typed) onSave(typed);
    onClose();
  };
  return <input className="folder-name" aria-label="Name of this folder" placeholder="Name this folder" autoFocus maxLength={64}
    defaultValue={name} style={{ fontSize: Math.max(14, fontSize) }} onFocus={event => event.currentTarget.select()}
    onPointerDown={event => event.stopPropagation()} onDoubleClick={event => event.stopPropagation()}
    onBlur={keep} onKeyDown={event => {
      event.stopPropagation();
      if (event.key === 'Enter') keep(event);
      if (event.key === 'Escape') { kept.current = true; onClose(); }
    }} />;
}

export function FolderActions({ disabled, onOpen, onRename, onRemove }) {
  const button = (label, Icon, onClick, title) => <button className="editor-object-toolbar-button" type="button"
    disabled={disabled} title={title} onClick={onClick}><Icon aria-hidden="true" />{label}</button>;
  return <>
    {button('Open folder', FolderOpen, onOpen, 'Arrange the works in it. A double-click on the tile does the same')}
    {button('Rename', PencilLine, onRename)}
    {button('Remove folder', Trash2, onRemove, 'Take this folder off the page; its works stay in your Library')}
  </>;
}

// Where in the row a dragged work lands: before the first thumbnail whose middle
// is past the pointer, counted without the dragged one.
function placeAt(row, x, id) {
  const others = [...row.querySelectorAll('[data-folder-work]')].filter(node => node.dataset.folderWork !== id);
  const at = others.findIndex(node => { const { left, width } = node.getBoundingClientRect(); return x < left + width / 2; });
  return at < 0 ? others.length : at;
}

// The works of the selected folder, under the page: which one is on the tile,
// their order, one less, one more. Works from the Library can be dropped here.
export function FolderStrip({ cellId, name, works, front, disabled, onFront, onMove, onRemove, onAdd }) {
  const row = useRef(null), [drag, setDrag] = useState(null), [target, setTarget] = useState(null);
  const over = event => {
    if (!drag) return;
    event.preventDefault();
    setTarget(placeAt(row.current, event.clientX, drag));
  };
  // The line where the dragged work lands: before a thumbnail, or after the last one.
  const dropMark = work => {
    const others = works.filter(item => item.id !== drag);
    if (target === null) return undefined;
    if (others[target] === work) return 'before';
    return target === others.length && others.at(-1) === work ? 'after' : undefined;
  };
  const stop = () => { setDrag(null); setTarget(null); };
  const drop = event => {
    if (!drag) return;
    event.preventDefault();
    const to = placeAt(row.current, event.clientX, drag);
    stop();
    if (works[to]?.id !== drag) onMove(drag, to);
  };
  const keys = (event, work, index) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step || !event.altKey || !works[index + step]) return;
    event.preventDefault();
    event.stopPropagation();
    onMove(work.id, index + step);
  };
  return <section className="folder-strip" data-folder-cell={cellId} data-space-selection-tools aria-label={`Works in ${name}`}>
    <p><strong>{name}</strong><span>{works.length ? 'Click one to put it on the tile. Drag to change the order.' : 'This folder is empty. Add works to it.'}</span></p>
    <div ref={row} onDragOver={over} onDrop={drop}>
      {works.map((work, index) => <div key={work.id} className="folder-strip-work" data-folder-work={work.id}
        data-front={work.id === front || undefined} data-dragged={work.id === drag || undefined}
        data-drop={dropMark(work)} draggable={!disabled}
        onDragStart={event => { event.dataTransfer.effectAllowed = 'move'; setDrag(work.id); }} onDragEnd={stop}>
        <button type="button" disabled={disabled} aria-pressed={work.id === front} title={`${nameOf(work)}: put it on the tile`}
          aria-label={`Put ${nameOf(work)} on the tile`} onKeyDown={event => keys(event, work, index)} onClick={() => onFront(work.id)}>
          <ImageSample url={assetPictureUrl(work.artwork.asset)} size={160} />
          {work.id === front && <small>on the tile</small>}
        </button>
        <button type="button" className="folder-strip-out" disabled={disabled} title="Take it out of the folder; it stays in your Library"
          aria-label={`Take ${nameOf(work)} out of the folder`} onClick={() => onRemove(work)}><X aria-hidden="true" /></button>
      </div>)}
      {works.length < MAX_FOLDER_WORKS && <button type="button" className="folder-strip-add" disabled={disabled} onClick={onAdd}><Plus aria-hidden="true" />Add</button>}
    </div>
  </section>;
}
