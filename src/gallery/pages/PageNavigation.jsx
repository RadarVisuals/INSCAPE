import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, LayoutGrid } from 'lucide-react';
import { pageRoute } from './pageRoute.js';
import './pageNavigation.css';

export const groupLabel = (groups, index) => groups[index].name || (groups.length > 1 ? `Group ${index + 1}` : '');

// Where you are and where you can go, in the bar above the page: other groups
// up and down, the page before and after this one, and the overview in between.
export default function PageNavigation({ groups, index, overview, disabled, onGo, onOverview, children }) {
  const { group, column, next, previous, up, down } = pageRoute(groups, index);
  const paged = groups.at(-1).pages.at(-1) > 0, name = groupLabel(groups, group);
  const step = (label, Icon, target) => <button type="button" aria-label={label} title={label}
    disabled={disabled || overview || target === null} onClick={() => onGo(target)}><Icon size={16} aria-hidden="true" /></button>;
  return <nav className="page-navigation" aria-label="Pages">
    {groups.length > 1 && <>{step('Previous group', ArrowUp, up)}{step('Next group', ArrowDown, down)}</>}
    {paged && step('Previous page', ChevronLeft, previous)}
    <button type="button" className="page-navigation-overview" disabled={disabled} aria-pressed={overview}
      title={overview ? 'Back to the page' : 'All pages'} onClick={onOverview}>
      <LayoutGrid size={14} aria-hidden="true" />
      {paged ? <span aria-live="polite">{name && <b>{name}</b>} {column + 1} / {groups[group].pages.length}</span> : <span>Pages</span>}
    </button>
    {paged && step('Next page', ChevronRight, next)}
    {children}
  </nav>;
}
