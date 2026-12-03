import { useMemo } from 'react';
import CompositionOverview from '../gallery/CompositionOverview.jsx';
import CompositionSources from '../gallery/CompositionSources.jsx';
import { compositionOverviewModel } from '../gallery/compositionOverviewModel.js';
import './publishedCompositions.css';

export default function PublishedCanvasGallery({ toolbarHost, entries, snapshot, persona, view, onViewChange,
  selectedId, onSelect, cardSize, onCardSize, cameraMemory }) {
  const previews = useMemo(() => {
    const byId = new Map(snapshot.entries.map(entry => [entry.id, entry]));
    return entries.map(item => {
      const entry = byId.get(item.id);
      return { ...entry, model: compositionOverviewModel(entry.draft) };
    });
  }, [entries, snapshot]);
  const selected = previews.find(item => item.id === selectedId) || previews[0];
  if (!selected) return <main className="published-work-list"><h1>Gallery</h1><p>No scapes in Gallery yet.</p></main>;
  return <CompositionSources snapshot={snapshot} profile={persona}>
    <CompositionOverview toolbarHost={toolbarHost} visitorHeader items={previews} previews={previews} selected={selected} model={selected.model}
      profile={{ name: persona.profile.displayName, avatarUrl: persona.profile.avatarUrl }}
      onSelect={onSelect} view={view} onViewChange={onViewChange} cardSize={cardSize} onCardSize={onCardSize} cameraMemory={cameraMemory} />
  </CompositionSources>;
}
