import { addImageModule } from '../image/imageModuleSession.js';
import { compositionModuleWindow } from './compositionEditorDocument.js';

// Puts the first work on a page made from the “Series page” template, where its
// series goes.
export function addFirstWork(scope, artwork) {
  const series = scope.getCells().find(cell => cell.strips);
  const { left, top, width, height } = compositionModuleWindow(scope.getComposition(), series.id);
  return addImageModule(scope, scope.getProfileAddress(), { cellId: series.id, artwork, position: { left, top }, size: { width, height } });
}
