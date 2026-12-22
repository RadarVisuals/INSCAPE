import { useMemo } from 'react';
import CompositionOverview from '../gallery/CompositionOverview.jsx';
import CompositionSources from '../gallery/CompositionSources.jsx';
import { compositionOverviewModel } from '../gallery/compositionOverviewModel.js';
import { useSmallScreen } from '../studio/editor/StudioSmallScreen.jsx';
import '../studio/studioWindow.css';
import './publishedCompositions.css';

export default function PublishedCanvasGallery({ toolbarHost, entries, snapshot, persona, view, onViewChange,
  selectedId, onSelect, cardSize, cameraMemory, onCreate }) {
  const small = useSmallScreen();
  const previews = useMemo(() => {
    const byId = new Map(snapshot.entries.map(entry => [entry.id, entry]));
    return entries.map(item => {
      const entry = byId.get(item.id);
      return { ...entry, model: compositionOverviewModel(entry.draft) };
    });
  }, [entries, snapshot]);
  const selected = previews.find(item => item.id === selectedId) || previews[0];
  // The owner gets a way into Studio Scapes; visitors and small screens see the plain line.
  if (!selected) return <main className="published-work-list">
    <h1>Gallery</h1>
    <p>No scapes in Gallery yet.</p>
    {onCreate && !small && <button type="button" className="studio-window-primary" onClick={onCreate}>
      Make a scape in Studio</button>}
  </main>;
  return <CompositionSources snapshot={snapshot} artist={persona.profile.displayName}>
    <CompositionOverview toolbarHost={toolbarHost} items={previews} selected={selected} model={selected.model}
      profile={{ name: persona.profile.displayName, avatarUrl: persona.profile.avatarUrl }}
      onSelect={onSelect} view={view} onViewChange={onViewChange} cardSize={cardSize} cameraMemory={cameraMemory} />
  </CompositionSources>;
}
