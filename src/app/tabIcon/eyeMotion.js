// How the eye in the browser tab moves. Times are in seconds, places in the
// drawing's own pixels, measured from where the iris is drawn.

export const LOOK_AROUND_SECONDS = 9.6;
export const GLANCE_SECONDS = 2;
const RING_SECONDS = 2.4;

const AHEAD = [-100, 10];
const LEFT = [-225, 15];
const RIGHT = [115, 20];

// Paranoid: it jumps, checks the same side twice, and ends in one long stare.
// Chrome repaints a tab icon only 4 to 5 times a second, so it holds every look
// for 0.3 s or more and never stops halfway a jump.
const LOOK_AROUND = [
  [0, AHEAD], [0.5, LEFT], [1.3, RIGHT], [1.6, LEFT], [2.1, AHEAD],
  [2.4, RIGHT], [3.5, [-225, -40]], [3.8, AHEAD], [4.1, LEFT], [4.9, RIGHT],
  [5.2, [60, 95]], [5.5, RIGHT], [6.1, LEFT], [6.4, AHEAD],
];
const GLANCE = [[0, LEFT], [0.5, RIGHT], [0.9, LEFT], [1.3, RIGHT], [1.7, AHEAD]];

const lookAt = (looks, time) => looks.findLast(([start]) => start <= time)[1];

const ease = value => {
  const part = Math.min(Math.max(value, 0), 1);
  return part * part * (3 - 2 * part);
};

// A ring starts clear of the eye's white and grows until it is past the corners.
function ringAt(time) {
  const part = (time % RING_SECONDS) / RING_SECONDS;
  return {
    y: 988 + 10 * part,
    radiusX: 760 + 680 * part,
    radiusY: 640 + 790 * part,
    width: 190 * ease(part / 0.22),
  };
}

// Something arrived: a smaller eye that looks around, with rings going out.
export const alertAt = time => ({
  scale: 0.8,
  look: lookAt(LOOK_AROUND, time % LOOK_AROUND_SECONDS),
  ring: ringAt(time),
});

// The same without motion, for people who prefer that.
export const STILL_ALERT = { scale: 0.8, look: [0, 0], ring: ringAt(0.8) };

// Nothing arrived, the eye is only nervous. No ring: that one means something.
export const glanceAt = time => ({ scale: 1, look: lookAt(GLANCE, time), ring: null });
