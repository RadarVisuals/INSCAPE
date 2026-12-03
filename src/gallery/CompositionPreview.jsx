import { useLayoutEffect, useMemo, useRef } from 'react';
import { ArrowLeft } from 'lucide-react';
import CompositionSources from './CompositionSources.jsx';
import CompositionOverviewPreview from './CompositionOverviewPreview.jsx';
import { compositionOverviewModel } from './compositionOverviewModel.js';
import './compositionOverview.css';
import './compositionPreview.css';

export default function CompositionPreview({ entry, snapshot, onClose }) {
  const dialog = useRef(null);
  const model = useMemo(() => compositionOverviewModel(entry.draft), [entry.draft]);
  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);

  return <dialog ref={dialog} className="studio-composition-preview" aria-label="Composition preview"
    onCancel={event => {
      if (event.target !== event.currentTarget) return;
      event.preventDefault();
      onClose();
    }}>
    <header><button type="button" onClick={() => onClose()} autoFocus>
      <ArrowLeft size={16} aria-hidden="true" />Back to editing
    </button></header>
    <CompositionSources snapshot={snapshot}>
      <CompositionOverviewPreview model={model} name={entry.name} presenting emptyHint="" />
    </CompositionSources>
  </dialog>;
}
