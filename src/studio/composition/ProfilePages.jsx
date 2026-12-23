import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import PageNavigation from '../../gallery/pages/PageNavigation.jsx';
import PageOverview from '../../gallery/pages/PageOverview.jsx';
import usePageModels from '../../gallery/pages/usePageModels.js';
import CompositionPresentation from './CompositionPresentation.jsx';
import { compositionPageGroups } from './compositionPages.js';
import './profilePages.css';

// The pages of the Profile page in Studio: the same bar and the same overview
// visitors have, and here the overview is where the pages are arranged.
export default function ProfilePages({ store, mode, snapshot, disabled, frame, onShow, onEdit }) {
  const [overview, setOverview] = useState(null); // 'open' or 'closing'
  const scape = store.getScape(), groups = useMemo(() => scape && compositionPageGroups(scape), [scape]);
  if (!scape) return null;
  const index = store.getPage();
  return createPortal(<div className="profile-pages" data-workflow-palette="editor">
    <PageNavigation groups={groups} index={index} overview={overview === 'open'} disabled={disabled} onGo={onShow}
      onOverview={() => setOverview(current => current ? 'closing' : 'open')} />
    {overview && <ArrangePages {...{ scape, groups, index, mode, snapshot, disabled, frame, onShow, onEdit }} closing={overview === 'closing'}
      onClose={() => setOverview('closing')} onClosed={() => setOverview(null)} />}
  </div>, document.body);
}

function ArrangePages({ scape, mode, snapshot, onClose, ...overview }) {
  const pages = usePageModels(scape, mode);
  // The editor behind the overview hears nothing but Undo and Redo.
  const key = event => {
    if (event.ctrlKey || event.metaKey) return;
    event.stopPropagation();
    if (event.key === 'Escape') onClose();
  };
  return <section className="profile-pages-overview" aria-label="Arrange pages" onKeyDown={key}>
    <CompositionPresentation snapshot={snapshot}>
      <PageOverview pages={pages} {...overview} />
    </CompositionPresentation>
  </section>;
}
