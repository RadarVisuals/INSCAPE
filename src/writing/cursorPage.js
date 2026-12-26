import { pageAt } from './writingPages.js';

// Which page the cursor stands on. A browser measures a line break as if its
// paragraph were never divided over pages, so only words and blocks count here.
export function cursorPage(view, flow, size) {
  const { selection } = view.state;
  const { $head, node } = selection;
  const origin = flow.getBoundingClientRect();
  const pageOf = rect => pageAt(rect.left - origin.left, size.step);
  if (node) return pageOf(view.nodeDOM(selection.from).getBoundingClientRect());
  const { nodeBefore, nodeAfter, parent } = $head;
  if (nodeAfter?.isText || !parent.isTextblock || !parent.childCount) return pageOf(view.coordsAtPos($head.pos));
  if (nodeBefore?.isText) return pageOf(view.coordsAtPos($head.pos, -1));

  // An empty line between breaks: count the lines from the last words above it.
  let above = $head.index(), position = $head.pos, breaks = 0;
  while (above > 0 && !parent.child(above - 1).isText) {
    above -= 1;
    position -= parent.child(above).nodeSize;
    breaks += 1;
  }
  const block = view.nodeDOM($head.before());
  const words = above ? view.coordsAtPos(position, -1) : block.getClientRects()[0];
  const bottom = words.top - origin.top + (breaks + 1) * parseFloat(getComputedStyle(block).lineHeight);
  const height = size.height - 2 * size.padding;
  return pageOf(words) + Math.max(0, Math.ceil((bottom - 4) / height) - 1);
}
