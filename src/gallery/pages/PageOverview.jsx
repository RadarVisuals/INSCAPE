import { memo, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from 'lucide-react';
import { ArtworkPaused } from '../../artwork/ArtworkPaused.js';
import { GROUP_LIMIT, GROUP_NAME_LIMIT, PAGE_LIMIT } from '../../studio/composition/compositionPageRecords.js';
import CompositionOverviewPreview from '../CompositionOverviewPreview.jsx';
import { groupLabel } from './PageNavigation.jsx';
import './pageOverview.css';

const FLIGHT = { duration: 420, easing: 'cubic-bezier(.3, .7, .15, 1)' };
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const Picture = memo(function Picture({ model }) {
  return <CompositionOverviewPreview model={model} name="" thumbnail framed sidePreview />;
});

// Moves the whole board so that one small page lies exactly over the large one.
function overPage(board, picture, frame) {
  const from = board.getBoundingClientRect(), small = picture.getBoundingClientRect(), scale = frame.width / small.width;
  const x = frame.left - from.left - (small.left - from.left) * scale, y = frame.top - from.top - (small.top - from.top) * scale;
  return `translate(${x}px, ${y}px) scale(${scale})`;
}

// All pages at once: every group is a row that opens with its first page, the
// works beside it smaller. The page zooms out to its place here, and a click
// zooms in on another. With `onEdit` the maker arranges them here too.
export default function PageOverview({ pages, groups, index, frame, closing, disabled, onEdit, onShow, onClosed }) {
  const root = useRef(null), board = useRef(null), leaving = useRef(false);
  const picture = page => board.current.querySelector(`[data-page="${page}"] .page-overview-picture`);
  const fly = (page, direction) => {
    const large = !reducedMotion() && frame();
    if (!large) return Promise.resolve();
    const over = { transform: overPage(board.current, picture(page), large) }, place = { transform: 'none' };
    return board.current.animate(direction === 'in' ? [place, over] : [over, place], { ...FLIGHT, fill: direction === 'in' ? 'forwards' : 'none' })
      .finished.catch(() => {});
  };
  const leaveTo = page => {
    if (leaving.current) return;
    leaving.current = true;
    if (page !== index) onShow(page);
    void fly(page, 'in').then(onClosed);
  };
  const open = () => {
    picture(index).scrollIntoView({ block: 'nearest' });
    picture(index).closest('button').focus({ preventScroll: true, focusVisible: false });
    void fly(index, 'out');
  };
  const latest = useRef(null);
  latest.current = { open, leaveTo, index };
  useLayoutEffect(() => { latest.current.open(); }, []);
  useLayoutEffect(() => { if (closing) latest.current.leaveTo(latest.current.index); }, [closing]);
  const sorting = usePageSorting({ groups, onEdit, disabled });
  const full = pages.length >= PAGE_LIMIT, limit = full ? `At most ${PAGE_LIMIT} pages` : null;
  const action = (label, Icon, run, off, title = label) => <button type="button" aria-label={label} title={title}
    disabled={disabled || off} onClick={run}><Icon size={14} aria-hidden="true" /></button>;
  return <section ref={root} className="page-overview" aria-label="All pages" data-editable={onEdit ? '' : undefined}>
    <ArtworkPaused.Provider value>
      <div ref={board} className="page-overview-board">
        {groups.map((group, at) => <section key={pages[group.pages[0]].id} className="page-overview-group" aria-label={groupLabel(groups, at) || 'Pages'}>
          {(onEdit ? pages.length > 1 : groupLabel(groups, at)) && <header>
            {onEdit ? <GroupName key={group.name} name={group.name} placeholder={`Group ${at + 1}`} disabled={disabled} onSave={name => onEdit('renameGroup', [at, name])} />
              : <h2>{groupLabel(groups, at)}</h2>}
            {onEdit && groups.length > 1 && <>
              {action('Move group up', ArrowUp, () => onEdit('moveGroup', [at, at - 1]), at === 0)}
              {action('Move group down', ArrowDown, () => onEdit('moveGroup', [at, at + 1]), at === groups.length - 1)}</>}
          </header>}
          <ol {...sorting.row(at)}>
            {group.pages.map((page, place) => <li key={pages[page].id} data-page={page} data-opens={place === 0 || undefined} {...sorting.page(page, at, place)}>
              <button type="button" className="page-overview-page" aria-current={page === index ? 'page' : undefined}
                aria-label={[groupLabel(groups, at), `page ${place + 1} of ${group.pages.length}`].filter(Boolean).join(', ')}
                title={onEdit && pages.length > 1 ? 'Drag to move this page, or press Alt with an arrow key' : undefined} onClick={() => leaveTo(page)}>
                <span className="page-overview-picture" style={{ aspectRatio: pages[page].model.area.width / pages[page].model.area.height }}>
                  <Picture model={pages[page].model} /></span>
              </button>
              {onEdit && <span className="page-overview-actions">
                {action('Duplicate page', Copy, () => onEdit('duplicate', [page]), full, limit || 'Duplicate this page')}
                {pages.length > 1 && action('Delete page', Trash2, () => onEdit('remove', [page]), false, 'Delete this page and everything on it. Undo brings it back')}
              </span>}
            </li>)}
            {onEdit && <li><button type="button" className="page-overview-add" disabled={disabled || full} title={limit || 'Add a page to this group'}
              onClick={() => onEdit('add', [group.pages.at(-1)])}><Plus size={16} aria-hidden="true" /> Page</button></li>}
          </ol>
        </section>)}
        {onEdit && <button type="button" className="page-overview-add page-overview-add-group" disabled={disabled || full || groups.length >= GROUP_LIMIT}
          title={groups.length >= GROUP_LIMIT ? `At most ${GROUP_LIMIT} groups` : limit || 'Add a group below'} onClick={() => onEdit('addGroup', [])}>
          <Plus size={16} aria-hidden="true" /> Group</button>}
      </div>
    </ArtworkPaused.Provider>
  </section>;
}

// Saved when you leave the field or press Enter; Escape puts the old name back.
function GroupName({ name, placeholder, disabled, onSave }) {
  const cancelled = useRef(false);
  return <input defaultValue={name} placeholder={placeholder} aria-label="Name of this group" maxLength={GROUP_NAME_LIMIT} disabled={disabled}
    onKeyDown={event => {
      if (event.key !== 'Enter' && event.key !== 'Escape') return;
      event.stopPropagation();
      cancelled.current = event.key === 'Escape';
      if (cancelled.current) event.currentTarget.value = name;
      event.currentTarget.blur();
    }}
    onBlur={event => {
      if (!cancelled.current && event.currentTarget.value.trim() !== name) onSave(event.currentTarget.value);
      cancelled.current = false;
    }} />;
}

// Dragging a page to another place, in its own group or another one. Alt with an
// arrow key does the same: sideways within the group, up and down between them.
function usePageSorting({ groups, onEdit, disabled }) {
  const [dragged, setDragged] = useState(null), [target, setTarget] = useState(null);
  const total = groups.at(-1).pages.at(-1) + 1;
  if (!onEdit || disabled || total < 2) return { row: () => ({}), page: () => ({}) };
  const end = () => { setDragged(null); setTarget(null); };
  // The place counts the group's other pages, without the one that moves.
  const move = (page, group, before) => {
    const own = groups[group].pages.indexOf(page), place = own >= 0 && own < before ? before - 1 : before;
    if (own !== place) onEdit('move', [page, group, place]);
  };
  const over = (event, group, before) => {
    if (dragged === null) return;
    event.preventDefault();
    event.stopPropagation();
    if (target?.group !== group || target.before !== before) setTarget({ group, before });
  };
  const drop = event => {
    event.preventDefault();
    event.stopPropagation();
    if (dragged !== null && target) move(dragged, target.group, target.before);
    end();
  };
  const row = group => ({ onDragOver: event => over(event, group, groups[group].pages.length), onDrop: drop });
  const page = (index, group, place) => ({
    draggable: true,
    'data-dragged': dragged === index || undefined,
    'data-drop': target?.group !== group ? undefined : target.before === place ? 'before'
      : target.before === place + 1 && place === groups[group].pages.length - 1 ? 'after' : undefined,
    onDragStart: event => {
      setDragged(index);
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', `Page ${index + 1}`);
    },
    onDragOver: event => {
      const box = event.currentTarget.getBoundingClientRect();
      over(event, group, event.clientX > box.left + box.width / 2 ? place + 1 : place);
    },
    onDrop: drop,
    onDragEnd: end,
    onKeyDown: event => {
      const [across, along] = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[event.key] || [];
      if (!event.altKey || across === undefined) return;
      event.preventDefault();
      const other = groups[group + across];
      if (across && other) move(index, group + across, Math.min(place, other.pages.length));
      if (along && groups[group].pages[place + along] !== undefined) move(index, group, along > 0 ? place + 2 : place - 1);
    },
  });
  return { row, page };
}
