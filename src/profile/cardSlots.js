const EMPTY_PLACE = 3; // What each empty place in the last row costs, in pixels.
const ROUNDNESS = .22;

// The compact card's pictures fill whatever shape the card has: as large and
// as square as they can be, with the last row stretched to the full width.
export function cardSlots(width, height, count, gap) {
  if (!(width > 0) || !(height > 0) || !count) return [];
  let best = null;
  for (let columns = 1; columns <= count; columns += 1) {
    const rows = Math.ceil(count / columns);
    const across = (width - gap * (columns - 1)) / columns, down = (height - gap * (rows - 1)) / rows;
    const score = Math.min(across, down) - (columns * rows - count) * EMPTY_PLACE;
    if (!best || score > best.score) best = { score, columns, rows, across, down };
  }
  const { columns, rows, across, down } = best;
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / columns);
    const inRow = row === rows - 1 ? count - row * columns : columns;
    const wide = (width - gap * (inRow - 1)) / inRow;
    return { left: index % columns * (wide + gap), top: row * (down + gap), width: wide, height: down,
      borderRadius: Math.min(14, Math.min(across, down) * ROUNDNESS) };
  });
}
