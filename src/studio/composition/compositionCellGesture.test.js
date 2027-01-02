import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore } from '../saving/studioDraftStore.js';
import { createCompositionEditorScope } from './compositionEditorScope.js';
import { COMPOSITION_LAYOUT_DEFAULTS } from './compositionLayoutGenerator.js';
import { compositionModuleWindow, reconcileCompositionCells } from './compositionEditorDocument.js';
import { compositionCellFrames } from './compositionBento.js';
import { createCompositionCellGesture } from './compositionCellGesture.js';
import { createCompositionCellDrawGesture, drawCompositionBentoCell } from './compositionCellDrawing.js';
import { addTextModule } from '../text/textSession.js';

const profile = '0x' + '8'.repeat(40);
function fixture() {
  const data = new Map(); let fail = false;
  const storage = { getItem: k => data.get(k) ?? null, setItem: (k,v) => { if (fail) throw Error('Full'); data.set(k,v); }, removeItem: k => data.delete(k) };
  const root = createStudioDraftStore({ profileAddress: profile, storage }), scope = createCompositionEditorScope(root);
  scope.generateCellLayout({ ...COMPOSITION_LAYOUT_DEFAULTS, width: 1440, height: 900, columns: 3, rows: 1 }, 42, scope.getGeneration());
  const value = root.getDraft(), ids = value.cells.map(c => c.id);
  ids.forEach((id,i) => { value.canvas.shapes.find(s => s.id === id).frame = { left: 24+i*344, top: 24, width: 320, height: 280 }; });
  assert.ok(root.commitCompletedOperation(value, { expectedGeneration: root.getGeneration() }));
  return { root, scope, storage, ids, fail: v => { fail=v; } };
}
const frame = compositionModuleWindow;
const positions = value => compositionCellFrames(value).map(({id,left,top}) => ({id,left,top}));
function save(f,p) { return f.scope.editBento(p.action,p.args,f.scope.getGeneration()); }










test('drawing previews, native text movement, one Undo/Redo and reload share the same result', () => {
  const f=fixture(), a=f.ids[0], r=frame(f.scope.getComposition(),a);
  const target={...f.scope,commitCompletedOperation:(candidate,options)=>f.scope.commitInCell(a,candidate,options)};
  const text=addTextModule(target,profile,{frame:{...r,width:200,height:100}});
  const origin=structuredClone(f.scope.getComposition()), generation=f.scope.getGeneration();
  const gesture=createCompositionCellDrawGesture(origin,'shape:drawn',{x:24,y:24},1,a);
  let p; for (const x of [30,60,120,200]) p=gesture({x,y:120},true,true);
  assert.equal(f.scope.getGeneration(),generation); assert.deepEqual(f.scope.getComposition(),origin);
  save(f,p); const after=f.scope.getComposition();
  assert.deepEqual(after,reconcileCompositionCells(origin,p.next,{moveContents:true}));
  assert.deepEqual(after.texts,origin.texts);
  assert.deepEqual(frame(after,text),{...frame(origin,text),left:frame(origin,text).left+frame(after,a).left-frame(origin,a).left});
  assert.ok(f.scope.undo()); assert.deepEqual(f.scope.getComposition(),origin);
  assert.ok(f.scope.redo()); assert.deepEqual(f.scope.getComposition(),after);
  const reopened=createCompositionEditorScope(createStudioDraftStore({ profileAddress:profile,storage:f.storage}));
  assert.deepEqual(reopened.getComposition(),after); reopened.release(); f.scope.release();
});

test('invalid, stale, failed or abandoned drawing cannot save a partial cell or move its neighbours', () => {
  const f=fixture(), origin=structuredClone(f.scope.getComposition()), generation=f.scope.getGeneration();
  const args=['shape:drawn',{left:24,top:24,width:200,height:120},'right'];
  for (const bad of [[f.ids[0],args[1],'right'],['bad',args[1],'right'],[args[0],{...args[1],width:0},'right'],
    [args[0],{...args[1],left:NaN},'right'],[args[0],args[1],'unknown'],[args[0],{...args[1],left:17000},'right']]) {
    assert.throws(()=>f.scope.editBento('drawCell',bad,generation)); assert.deepEqual(f.scope.getComposition(),origin);
  }
  createCompositionCellDrawGesture(origin,args[0],{x:24,y:24},1)({x:200,y:120},false,true);
  const fresh=createCompositionCellDrawGesture(origin,args[0],{x:24,y:24},1);
  assert.equal(fresh({x:2,y:2}),null); assert.deepEqual(f.scope.getComposition(),origin);
  const p=fresh({x:200,y:120},false,true);
  f.fail(true); assert.throws(()=>save(f,p),/saved/); f.fail(false);
  assert.deepEqual(f.scope.getComposition(),origin); assert.equal(f.scope.getGeneration(),generation);
  save(f,p); const after=f.scope.getComposition();
  assert.throws(()=>f.scope.editBento('drawCell',args,generation),/changed/); assert.deepEqual(f.scope.getComposition(),after);
  assert.ok(f.scope.undo()); assert.deepEqual(f.scope.getComposition(),origin);
  f.scope.release(); assert.throws(()=>f.scope.editBento('drawCell',args,generation),/active/);
});

test('the first drawn cell gets normal spacing and writes to the same document and retains profile data', () => {
  const data=new Map(), storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const root=createStudioDraftStore({ profileAddress:profile,storage}), scope=createCompositionEditorScope(root);
  const original=structuredClone(root.getDraft()), value=scope.getComposition();
  assert.equal(value.cells.length,0);
  const p=createCompositionCellDrawGesture(value,'shape:first',{x:24,y:24},1)({x:320,y:240},true);
  scope.editBento(p.action,p.args,scope.getGeneration());
  assert.deepEqual(scope.getComposition().bento,{gap:24,padding:24});
  const after=root.getSnapshot(); assert.equal(after, scope.getSnapshot());
  assert.deepEqual(after.identityPresentation, original.identityPresentation);
  assert.equal(after.profileAddress, original.profileAddress);
  assert.ok(scope.undo()); assert.deepEqual(scope.getComposition(),value); scope.release();
});

test('drawing retains minimum size when returning to its anchor and rejects full layouts', () => {
  const f=fixture(), value=f.scope.getComposition();
  const gesture=createCompositionCellDrawGesture(value,'shape:drawn',{x:24,y:500},1);
  gesture({x:200,y:120}); const p=gesture({x:0,y:0});
  assert.ok(frame(p.next,'shape:drawn').width>=80); assert.ok(frame(p.next,'shape:drawn').height>=24);
  assert.deepEqual(p.guides,[]);
  const full={...value,cells:Array.from({length:16},()=>value.cells[0])};
  assert.throws(()=>drawCompositionBentoCell(full,'shape:drawn',{left:24,top:500,width:200,height:120},'right'),/room/);
  f.scope.release();
});

test('an edge moves the shared line on the grid; outer sides and Alt behave as the handles promise', () => {
  const f = fixture(), [a, b] = f.ids, origin = f.scope.getComposition(), before = structuredClone(origin);
  const gesture = createCompositionCellGesture(origin, a, 'e', 1);
  assert.equal(gesture({ x: 3, y: 0 }), null, 'a light touch does not start');
  const snapped = gesture({ x: 50, y: 0 });
  assert.equal(snapped.action, 'resizeCell');
  assert.equal(frame(snapped.next, a).width, 360, 'the line lands on the 24 px grid');
  assert.deepEqual([frame(snapped.next, b).left, frame(snapped.next, b).width], [408, 280], 'the neighbour gives the space');
  assert.equal(frame(gesture({ x: 50, y: 0 }, true).next, a).width, 370, 'Alt skips the grid');
  assert.deepEqual(f.scope.getComposition(), before, 'previews never change the document');
  assert.equal(createCompositionCellGesture(origin, a, 'w', 1)({ x: 60, y: 0 }), null, 'the outer edge has no line to move');
  assert.ok(save(f, snapped)); assert.equal(frame(f.scope.getComposition(), a).width, 360);
  assert.ok(f.scope.undo()); assert.deepEqual(f.scope.getComposition(), before);
  f.scope.release();
});

test('dropping a cell on another swaps their places, contents included, in one Undo', () => {
  const f = fixture(), [a, , c] = f.ids, origin = f.scope.getComposition(), before = structuredClone(origin);
  const gesture = createCompositionCellGesture(origin, a, null, 1);
  assert.equal(gesture({ x: 20, y: 0 }), null, 'still over its own place');
  const proposal = gesture({ x: frame(origin, c).left - frame(origin, a).left, y: 0 });
  assert.deepEqual(proposal.args, [[a], c]);
  assert.ok(save(f, proposal));
  const after = f.scope.getComposition();
  assert.deepEqual(frame(after, a), frame(before, c)); assert.deepEqual(frame(after, c), frame(before, a));
  assert.ok(f.scope.undo()); assert.deepEqual(f.scope.getComposition(), before);
  f.scope.release();
});

test('a new cell takes the loose works it is drawn over and leaves a larger backdrop alone', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  const scope = createCompositionEditorScope(createStudioDraftStore({ profileAddress: profile, storage }));
  const text = left => addTextModule(scope, profile, { frame: { left, top: 100, width: 320, height: 160 } });
  const backdrop = addTextModule(scope, profile, { frame: { left: 0, top: 0, width: 700, height: 500 } });
  const inside = text(120), outside = text(800);
  const before = structuredClone(scope.getComposition());
  scope.editBento('drawCell', ['shape:drawn', { left: 100, top: 80, width: 400, height: 300 }, 'right'], scope.getGeneration());
  const after = scope.getComposition(), [cell] = after.cells;
  assert.deepEqual(cell.members, [inside]);
  assert.deepEqual(frame(after, inside), frame(before, inside));
  assert.deepEqual(after.artworkLayers, [backdrop, 'shape:drawn', inside, outside]);
  assert.ok(scope.undo());
  assert.deepEqual(scope.getComposition(), before);
  scope.release();
});

test('a halved cell\'s line can be brought level with the one beside it again', () => {
  const f=fixture(), [a,b]=f.ids;
  for (const [id,below] of [[a,'shape:below-a'],[b,'shape:below-b']]) assert.ok(save(f,{action:'splitCell',args:[id,'y',below]}));
  const level=frame(f.scope.getComposition(),b).height;
  const drag=dy=>save(f,createCompositionCellGesture(f.scope.getComposition(),a,'s',1)({x:0,y:dy}));
  assert.ok(drag(60)); assert.notEqual(frame(f.scope.getComposition(),a).height,level);
  assert.ok(drag(level-frame(f.scope.getComposition(),a).height+5));
  assert.equal(frame(f.scope.getComposition(),a).height,level);
});
