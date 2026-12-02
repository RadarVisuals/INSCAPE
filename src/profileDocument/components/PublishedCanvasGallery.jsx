import { useMemo } from 'react';
import WorkbenchOverview from '../../public/workbenchOverview/WorkbenchOverview.jsx';
import CompositionSources from '../../public/workbenchOverview/CompositionSources.jsx';
import { workbenchOverviewModel } from '../../public/workbenchOverview/workbenchOverviewModel.js';
import './publishedCompositions.css';

export default function PublishedCanvasGallery({ toolbarHost, entries, snapshot, persona, view, onViewChange,
  selectedId, onSelect, cardSize, onCardSize, cameraMemory, onEdit, onManageWorks, onNewComposition }) {
  const previews = useMemo(() => {
    const byId = new Map(snapshot.entries.map(entry => [entry.id, entry]));
    return entries.map(item => {
      const entry = byId.get(item.id);
      return { ...entry, model: workbenchOverviewModel(entry.draft) };
    });
  }, [entries, snapshot]);
  const selected = previews.find(item => item.id === selectedId) || previews[0];
  if (!selected) return <main className="published-work-list"><h1>Gallery</h1><p>No compositions in Gallery yet.</p>{onNewComposition && <button type="button" onClick={() => onNewComposition()}>New composition</button>}{onManageWorks && <button type="button" onClick={onManageWorks}>Manage works</button>}</main>;
  return <CompositionSources snapshot={snapshot} profile={persona}>
    <WorkbenchOverview toolbarHost={toolbarHost} visitorHeader galleryAddress={onEdit ? snapshot.profileAddress : undefined} items={previews} previews={previews} selected={selected} model={selected.model}
      profile={{ name: persona.profile.displayName, avatarUrl: persona.profile.avatarUrl }} onEdit={onEdit}
      onSelect={onSelect} view={view} onViewChange={onViewChange} cardSize={cardSize} onCardSize={onCardSize} cameraMemory={cameraMemory} />
  </CompositionSources>;
}
