// Where a work hangs: its place on the canvas and its size.
export function hungDraft(draft, id, frame) {
  const layout = draft.canvas || {};
  const placed = (layout.imageModules || []).some(item => item.id === id);
  const position = { left: frame.left, top: frame.top };
  return { ...draft,
    imageModules: draft.imageModules.map(item => item.id === id ? { ...item, width: frame.width, height: frame.height } : item),
    canvas: { ...layout, imageModules: placed ? layout.imageModules.map(item => item.id === id ? { ...item, position } : item)
      : [...(layout.imageModules || []), { id, open: true, position }] } };
}
