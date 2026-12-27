// The index on the card shows its folders like the apps on a phone, but without
// names: icons of a fixed size, from the top left. An icon never grows with the card.
const LARGEST = 72, SMALLEST = 48, SMALLEST_ON_LOW_CARD = 24;
const GAP = 14, WIDEST_GAP = 44;

const fitting = (room, size) => Math.floor((room + GAP) / (size + GAP));

// The size of the icons, and how they spread over the width. Where not all of
// them fit they stay large enough to press, and the index scrolls.
export function indexLayout(width, height, count) {
  if (!(width > 0) || !(height > 0)) return null;
  const smallest = Math.min(width, height) >= SMALLEST ? SMALLEST : SMALLEST_ON_LOW_CARD;
  let icon = LARGEST;
  while (icon > smallest && fitting(width, icon) * fitting(height, icon) < count) icon -= 4;
  const columns = Math.max(1, fitting(width, icon));
  const across = columns > 1 ? Math.min(WIDEST_GAP, (width - columns * icon) / (columns - 1)) : 0;
  return { icon, columns, across, down: GAP };
}
