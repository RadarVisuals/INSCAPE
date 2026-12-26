// The index on the card shows its places like the apps on a phone: icons of a
// fixed size with a name under them, from the top left. An icon never grows with
// the card.
const LARGEST = 72, SMALLEST_NAMED = 48, SMALLEST = 24;
const NAME = 38; // Two lines of a name, and the room above them.
const GAP = 14, WIDEST_GAP = 44;

const fitting = (room, size) => Math.floor((room + GAP) / (size + GAP));

function iconsOf(width, height, count, { smallest, below }) {
  for (let icon = LARGEST; icon >= smallest; icon -= 4) {
    if (fitting(width, icon) * fitting(height, icon + below) >= count) return icon;
  }
  return null;
}

// The size of the icons, whether they have their names, and how they spread over
// the width. Where not all of them fit they keep their names, and the index
// scrolls. Only a card too low for one named icon shows icons alone.
export function indexLayout(width, height, count) {
  if (!(width > 0) || !(height > 0)) return null;
  const named = width >= SMALLEST_NAMED && height >= SMALLEST_NAMED + NAME;
  const icon = named ? iconsOf(width, height, count, { smallest: SMALLEST_NAMED, below: NAME }) || SMALLEST_NAMED
    : iconsOf(width, height, count, { smallest: SMALLEST, below: 0 }) || SMALLEST;
  const columns = Math.max(1, fitting(width, icon));
  const across = columns > 1 ? Math.min(WIDEST_GAP, (width - columns * icon) / (columns - 1)) : 0;
  return { icon, columns, named, across, down: GAP };
}
