// Where the dragged cells land when let go: a line between cells, or the cell
// they trade places with. The words travel with the pointer.
export default function CellDropMark({ drop, project }) {
  const swaps = Boolean(drop.cell);
  const line = !swaps && project(drop.axis === 'x'
    ? { left: drop.at, top: drop.from, width: 0, height: drop.to - drop.from }
    : { left: drop.from, top: drop.at, width: drop.to - drop.from, height: 0 });
  return <>
    <div className="composition-bento-drop" data-swap={swaps || undefined} data-axis={drop.axis}
      style={swaps ? project(drop.cell) : line} aria-hidden="true" />
    <span className="composition-bento-drop-words" style={{ left: drop.x, top: drop.y }} aria-hidden="true">
      {swaps ? 'Swap places' : drop.count > 1 ? `Put ${drop.count} cells here` : 'Put here'}
    </span>
  </>;
}
