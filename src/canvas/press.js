// A press that travelled is a swipe or a drag, never a click.
export const CLICK_SLOP = 6;
export const pressTravelled = (start, end) => !start
  || Math.hypot(end.x - start.x, end.y - start.y) > CLICK_SLOP;
