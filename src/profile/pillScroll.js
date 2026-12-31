// How far a visitor scrolls one way before the pill follows, so it never jitters.
const THRESHOLD = 12;

// Whether the pill is out of sight after a scroll. `from` is what this returned
// before: `turned` is where the page last changed direction. Scrolling down
// hides the pill, scrolling up brings it back, and so do both ends of the page.
// iPhone reports places beyond those ends while the page bounces.
export function pillAfterScroll(from, { top, height, room }) {
  const end = Math.max(0, height - room);
  const place = Math.min(Math.max(top, 0), end);
  if (place === 0 || place >= end - 1) return { hidden: false, turned: place };
  const turned = from.hidden ? Math.max(from.turned, place) : Math.min(from.turned, place);
  if (Math.abs(place - turned) <= THRESHOLD) return { hidden: from.hidden, turned };
  return { hidden: !from.hidden, turned: place };
}
