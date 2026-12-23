import { useEffect, useMemo, useRef, useState } from 'react';
import { compositionPageGroups } from '../../studio/composition/compositionPages.js';
import NativeComposition from '../NativeComposition.jsx';
import { groupLabel } from './PageNavigation.jsx';
import usePageModels from './usePageModels.js';
import './stackedPages.css';

// Mounted a few screens before it comes into view, and from then on.
function LatePage({ page, first }) {
  const node = useRef(null), [near, setNear] = useState(first);
  useEffect(() => {
    if (near) return undefined;
    const observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) setNear(true); }, { rootMargin: '200% 0px' });
    observer.observe(node.current);
    return () => observer.disconnect();
  }, [near]);
  return near ? <NativeComposition composition={page} interactive fit /> : <div ref={node} className="stacked-page-ahead" />;
}

// On a phone all pages follow each other down the screen, group after group.
export default function StackedPages({ scape, mode }) {
  const pages = usePageModels(scape, mode), groups = useMemo(() => compositionPageGroups(scape), [scape]);
  return groups.map((group, at) => <section key={pages[group.pages[0]].id} className="stacked-pages">
    {group.name && <h2>{groupLabel(groups, at)}</h2>}
    {group.pages.map(page => <LatePage key={pages[page].id} page={pages[page].model.composition} first={page === 0} />)}
  </section>);
}
