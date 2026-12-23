import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { compositionBentoSettings } from '../../studio/composition/compositionBento.js';
import { compositionPageGroups } from '../../studio/composition/compositionPages.js';
import { canvasArea } from '../../studio/saving/domain/canvasArea.js';
import PageNavigation from './PageNavigation.jsx';
import PageOverview from './PageOverview.jsx';
import PageStage from './PageStage.jsx';
import { pageRoute } from './pageRoute.js';
import usePageInput from './usePageInput.js';
import usePageJourney from './usePageJourney.js';
import usePageModels from './usePageModels.js';
import './turningPages.css';

// The pages of a Profile page on a large screen: one whole page at a time, and
// the overview of all of them.
export default function TurningPages({ scape, mode }) {
  const root = useRef(null), stage = useRef(null);
  const groups = useMemo(() => compositionPageGroups(scape), [scape]);
  const shape = useMemo(() => {
    const { width, height } = canvasArea(scape.canvas);
    return { aspect: width / height, margin: compositionBentoSettings(scape).padding / width };
  }, [scape]);
  const pages = usePageModels(scape, mode);
  const journey = usePageJourney(groups, stage), { index, go } = journey;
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
