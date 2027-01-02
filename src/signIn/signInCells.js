// The empty bento on the wall around the two sign-in panels: [x, y, width, height] in
// pixels from the middle of the screen, where the panels together are 730 by 436.
const HALF_DOWN = 218;
const GAP = 22;
const CELLS = [
  // Around the panels.
  [-748, -472, 361, 232], [-365, -472, 177, 232], [-166, -472, 285, 232], [141, -472, 224, 232], [387, -472, 360, 380],
  [-748, -218, 361, 192], [-748, -4, 190, 222], [-536, -4, 149, 222], [387, -70, 140, 288], [549, -70, 198, 288],
  [-748, 240, 361, 260], [-365, 240, 354, 260], [11, 240, 161, 260], [194, 240, 171, 260], [387, 240, 360, 260],
  // Further out, for large screens.
  [-748, -760, 240, 266], [-486, -760, 330, 266], [-134, -760, 180, 266], [68, -760, 297, 266], [387, -760, 360, 266],
  [-748, 522, 190, 238], [-536, 522, 330, 238], [-184, 522, 260, 238], [98, 522, 210, 238], [330, 522, 417, 238],
  [-1320, -760, 550, 310], [-1320, -428, 262, 290], [-1036, -428, 266, 290], [-1320, -116, 550, 250],
  [-1320, 156, 320, 604], [-978, 156, 208, 240], [-978, 418, 208, 342],
  [769, -760, 266, 400], [1057, -760, 263, 230], [769, -338, 266, 190], [1057, -508, 263, 360],
  [769, -126, 551, 280], [769, 176, 220, 584], [1011, 176, 309, 230], [1011, 428, 309, 332],
];

// In a low window the panels shrink. What lies above and below them keeps its distance,
// and a gap beside them its share of their height, so that all gaps stay the same.
// `side` is -1 where the cell begins and 1 where it ends.
export function edge(at, side) {
  const beside = Math.abs(at) < HALF_DOWN;
  const share = beside ? (at + side * GAP / 2) / HALF_DOWN : Math.sign(at);
  return { share, rest: at - share * HALF_DOWN };
}

const down = (at, side) => {
  const { share, rest } = edge(at, side);
  return `calc(50% + ${-side * share} * var(--half-down) + ${-side * rest}px)`;
};

export function buildCells() {
  const cells = document.createElement('div');
  cells.className = 'sign-in-wall__cells';
  for (const [x, y, width, height] of CELLS) {
    const cell = cells.appendChild(document.createElement('i'));
    cell.style.left = `calc(50% + ${x}px)`;
    cell.style.right = `calc(50% - ${x + width}px)`;
    cell.style.top = down(y, -1);
    cell.style.bottom = down(y + height, 1);
  }
  return cells;
}
