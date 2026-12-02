import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import CompositionDocumentCanvas from '../src/composition/CompositionDocumentCanvas.jsx';
import CompositionPresentation from '../src/composition/CompositionPresentation.jsx';
import WorkbenchOverviewPreview from '../src/public/workbenchOverview/WorkbenchOverviewPreview.jsx';
import { createCompositionEditorDocument, withCompositionModuleWindow } from '../src/composition/compositionEditorDocument.js';
import { createArticle } from '../src/text/domain/article.js';
import '../src/index.css';
import '../src/text/text.css';
import '../src/public/ownerSystemWorkflow/workflowTokens.css';
import '../src/public/ownerSystemWorkflow/moduleSurface.css';
import '../src/public/workbenchOverview/workbenchOverview.css';

const query = new URLSearchParams(location.search), gap = Number(query.get('gap') || 0);
let composition = createCompositionEditorDocument();
composition.workbench.area = { left: 0, top: 0, width: 1000, height: 600 };
composition.surface = '#171717'; composition.bento = { gap, padding: 0 }; composition.frameRadius = 12;
composition.shapes = ['shape:a', 'shape:b'].map(id => ({ id, name: id, color: '#347ca8', opacity: .5, visibility: 'PUBLIC' }));
composition.cells = composition.shapes.map((shape, index) => ({ id: shape.id, members: index ? [] : ['text:cell'],
  radius: 28, mobile: { columns: 2, height: 180 }, contentLayout: { padding: 24, alignX: 'left', alignY: 'top' } }));
for (const [id, text] of [['text:cell', 'A measured line retains its original words and wrapping. '.repeat(60)],
  ['text:flow', 'A continuous article has independently sized reading windows. '.repeat(35)]]) {
  const article = createArticle(); article.title = '';
  article.appearance = { ...article.appearance, fontSize: 24, background: '#121212', opacity: .65,
    frame: true, padding: { top: 8, right: 8, bottom: 8, left: 8 },
    edges: { corners: [18, 18, 18, 18], shadow: true, grain: .1 } };
  article.content = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] };
  composition.texts.push({ id, article, visibility: 'PUBLIC' });
}
composition.shapes.push({ id: 'shape:detail', color: '#d8a456', opacity: .7, visibility: 'PUBLIC', grain: .25,
  outline: { width: 3, color: '#ffffff', opacity: .6 }, radius: 12 });
composition.shapes.push({ id: 'shape:grid', kind: 'grid', color: '#e5e5e5', opacity: .8, visibility: 'PUBLIC',
  grid: { spacing: 24, lineWidth: 1.5 } });
composition.shapes.push({ id: 'shape:texture', kind: 'texture', color: '#e5e5e5', opacity: .5, visibility: 'PUBLIC',
  texture: { scale: .8 }, blur: 2.5 });
composition.artworkLayers = [...composition.shapes.map(shape => shape.id), ...composition.texts.map(text => text.id)];
for (const [id, left, top, width, height] of [['shape:a', 0, 0, (1000-gap)/2, 400],
  ['shape:b', (1000+gap)/2, 0, (1000-gap)/2, 400], ['shape:detail', 800, 450, 160, 110],
  ['shape:grid', 630, 460, 70, 80], ['shape:texture', 720, 460, 60, 80],
  ['text:cell', 60, 60, 360, 240], ['text:flow', 30, 430, 300, 140]])
  composition = withCompositionModuleWindow(composition, id, { left, top, width, height });
composition.workbench.texts.find(text => text.id === 'text:flow').frames = [
  { id: 'text:continuation', window: { left: 440, top: 430, width: 180, height: 120 } },
];
const address = '0x' + '1'.repeat(40), source = { profileAddress: address, canvasId: 'workbench:fixture', moduleId: 'text:linked' };
const linked = createArticle('Linked article');
linked.content = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Source content keeps its original controls.' }] }] };
composition.cells[1].content = 'link:fixture';
composition.links = [{ id: 'link:fixture', source, destination: { ...source, destinationId: 'view:fixture' } }];
const snapshot = { profileAddress: address, entries: [{ id: 'workbench:fixture', draft: { texts: [{ id: 'text:linked', article: linked }] } }] };
const saved = JSON.stringify(composition);
function Fixture() {
  const [scale, setScale] = useState(.37);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const open = () => { window.projectionOpened = (window.projectionOpened || 0) + 1; };
  window.projectionFixture = { composition, saved, scale, setScale, setOffset };
  return <CompositionPresentation snapshot={snapshot} onOpenSource={open}>
    <main className="system-workflow" style={{ padding: 24.25, background: '#171717', minHeight: '100vh' }}>
      <section data-projection="reference" style={{ position: 'relative', width: 1000 * scale, height: 600 * scale }}>
        <div style={{ width: 1000, transformOrigin: '0 0', transform: `scale(${scale})` }}>
          <CompositionDocumentCanvas composition={composition} width={1000} onOpenSource={open} />
        </div>
      </section>
      <section data-projection="fitted" style={{ position: 'relative', marginTop: 32, width: 1000 * scale, height: 600 * scale }}>
        <WorkbenchOverviewPreview model={{ area: composition.workbench.area, items: [], composition }} name="Projection"
          viewport={{ width: 1000 * scale, height: 600 * scale }} camera={{ scale, offset }} presenting />
      </section>
      <section data-projection="neighbor" style={{ position: 'relative', marginTop: 32, width: 760, height: 400,
        transform: 'scale(.56)', transformOrigin: '0 0' }}>
        <WorkbenchOverviewPreview model={{ area: composition.workbench.area, items: [], composition }} name="Neighbor"
          presenting sidePreview />
      </section>
    </main>
  </CompositionPresentation>;
}
createRoot(document.getElementById('root')).render(<Fixture />);
