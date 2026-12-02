import React, { lazy, Suspense, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/index.css';

const Editor = lazy(() => import('../src/public/OwnerRuntimeBoundary.jsx'));
const profile = '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee00b2';
const workB = 'workbench:wireframe-b';

function Wireframe() {
  const [work, open] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  async function enter() {
    setLoading(true);
    setError('');
    try {
      const { prepareExampleWorks } = await import('./fixtures/wireframe-example.js');
      await prepareExampleWorks(profile, workB);
      open(workB);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setLoading(false);
    }
  }

  if (!work) return <main style={{ display: 'grid', placeContent: 'center', minHeight: '100dvh' }}>
    <button disabled={loading} onClick={enter} style={{ padding: '2rem 4rem', cursor: 'pointer' }}>
      {loading ? 'Opening…' : 'Open work B'}
    </button>
    {error && <p role="alert">{error}</p>}
  </main>;

  return <Suspense fallback={<p role="status">Opening editor…</p>}>
    <Editor ownerAuthoringEnabled workspaceProfileAddress={profile} viewedProfileAddress={profile}
      requestedWorkId={work} onEditorDocumentChange={open}
      returnLabel="Wireframe" onReturnToWorks={() => open(null)} />
  </Suspense>;
}

createRoot(document.getElementById('root')).render(<Wireframe />);
