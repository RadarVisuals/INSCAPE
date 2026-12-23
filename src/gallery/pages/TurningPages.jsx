import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { compositionPageGroups } from '../../studio/composition/compositionPages.js';
import PageNavigation from './PageNavigation.jsx';
import PageOverview from './PageOverview.jsx';
import PageStage from './PageStage.jsx';
import { pageRoute } from './pageRoute.js';
import { pageShape } from './pageStageLayout.js';
import usePageInput from './usePageInput.js';
import usePageJourney from './usePageJourney.js';
import usePageModels from './usePageModels.js';
import './turningPages.css';

// The pages of a Profile page on a large screen: one whole page at a time, and
// the overview of all of them. `memory` holds, per profile, the page a visitor
// was on, so coming back from the Gallery or another profile returns there.
export default function TurningPages({ scape, mode, address, memory }) {
  const root = useRef(null), stage = useRef(null);
  const groups = useMemo(() => compositionPageGroups(scape), [scape]);
  const shape = useMemo(() => pageShape(scape), [scape]);
  const pages = usePageModels(scape, mode);
  const [first] = useState(() => Math.max(0, scape.pages.findIndex(page => page.id === memory.get(address))));
  const journey = usePageJourney(groups, stage, first), { index, go } = journey, pageId = scape.pages[index].id;
  useEffect(() => { memory.set(address, pageId); }, [memory, address, pageId]);
  const [overview, setOverview] = useState(null); // 'open' or 'closing'
  usePageInput(stage, pageRoute(groups, index), go, !overview);
  const toggle = useCallback(() => setOverview(current => current ? 'closing' : 'open'), []);
  useEffect(() => {
    if (!overview) return undefined;
    const escape = event => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation(); // A page around this one stays open.
      setOverview('closing');
    };
    window.addEventListener('keydown', escape, true);
    return () => window.removeEventListener('keydown', escape, true);
  }, [overview]);
  // The small page that had the keyboard is gone; the pages have it again.
  const closed = () => {
    if (root.current.querySelector('.page-overview')?.contains(document.activeElement)) root.current.focus({ preventScroll: true, focusVisible: false });
    setOverview(null);
  };
  const frame = () => stage.current.querySelector('[data-current]')?.getBoundingClientRect();
  return <div ref={root} tabIndex={-1} className="turning-pages" data-overview={overview ? '' : undefined}>
    <PageNavigation groups={groups} index={index} overview={overview === 'open'} onGo={go} onOverview={toggle} />
    <PageStage stage={stage} groups={groups} journey={journey} shape={shape} pageAt={page => pages[page].model.composition} />
    {overview && <PageOverview pages={pages} groups={groups} index={index} frame={frame} closing={overview === 'closing'}
      onShow={page => go(page, { still: true })} onClosed={closed} />}
  </div>;
}
