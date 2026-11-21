import { useEffect, useMemo, useState } from 'react';
import PublishedCanvasGallery from '../../src/profileDocument/components/PublishedCanvasGallery.jsx';

export default function Folder({ folder, space, persona, session }) {
  const [settings, setSettings] = useState({ ...session.settings });
  const entries = useMemo(() => {
    const byId = new Map(space.entries.map(item => [item.id, item]));
    return folder.itemIds.map(id => byId.get(id)).filter(Boolean);
  }, [space, folder]);
  useEffect(() => {
    const save = () => session.persist();
    window.addEventListener('pagehide', save);
    return () => { window.removeEventListener('pagehide', save); queueMicrotask(save); };
  }, [session]);
  function change(patch) {
    Object.assign(session.settings, patch);
    setSettings({ ...session.settings });
    session.persist();
  }
  return <section className="space-folder" aria-label={folder.name}>
    {entries.length ? <>
      <PublishedCanvasGallery entries={entries} snapshot={space.snapshot} persona={persona}
        view={settings} onViewChange={change} selectedId={settings.selectedId} onSelect={selectedId => change({ selectedId })}
        cameraMemory={session.memory} cardSize={settings.cardSize} onCardSize={cardSize => change({ cardSize })} />
      <label className="space-view">View <select aria-label="Folder view" value={settings.layout}
        onChange={event => change({ layout: event.target.value })}>
        <option value="list">Index</option><option value="grid">Grid</option>
      </select></label>
    </> : <p className="space-status">No published works in this folder.</p>}
  </section>;
}
