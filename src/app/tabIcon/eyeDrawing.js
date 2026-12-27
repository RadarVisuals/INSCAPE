// Draws the eye of public/assets/brand/inscape-eye.svg on a canvas, so its iris
// can move. The shapes and numbers are those of that file.
const SQUARE = 'M1425.51,-4474.1L1425.51,-4356.8C1425.51,-4347.69 1418.1,-4340.3 1408.98,-4340.3L1291.74,-4340.3C1282.62,-4340.3 1275.21,-4347.69 1275.21,-4356.8L1275.21,-4474.1C1275.21,-4483.2 1282.62,-4490.6 1291.74,-4490.6L1408.98,-4490.6C1418.1,-4490.6 1425.51,-4483.2 1425.51,-4474.1Z';
const EYELID = 'M1036.77,410.309C1025.01,420.056 1033.88,470.098 1036.61,455.85C1039.08,442.994 1056.19,420.613 1073.91,415.642C1090.37,411.023 1109.38,423.853 1118.88,425.429C1122.95,426.104 1117.84,412.432 1116.43,411.054C1109.3,404.067 1110.53,396.344 1094.25,392.067C1066.22,384.705 1050.96,398.543 1036.77,410.309Z';

const GREY = 'rgb(185, 185, 185)';
// The black square within the file's 2000 by 2000 drawing.
const AREA = { x: 69.6, y: 68.2, width: 1856, height: 1859.5 };
const CENTRE = { x: 997.6, y: 988 };
const EYE_CENTRE = { x: 973.5, y: 937 };

const placed = (shape, matrix) => {
  const path = new Path2D();
  path.addPath(shape, matrix);
  return path;
};

const circle = (x, y, radius, matrix) => {
  const shape = new Path2D();
  shape.arc(x, y, radius, 0, Math.PI * 2);
  return placed(shape, matrix);
};

function createShapes() {
  const frame = new DOMMatrix([12.3485, 0, 0, 12.3717, -15677.3, 55624.6]);
  const within = matrix => frame
    .multiply(new DOMMatrix([0.857577, 0, 0, 0.907425, -52.8617, -8.82618]))
    .multiply(new DOMMatrix(matrix));
  const ball = within([5.42607, 1.06655, -1.1281, 5.12597, -5465.89, 12327]);
  const iris = within([4.0311, 0.792355, -0.83808, 3.80815, -3638.41, 7904.89]);
  return {
    square: placed(new Path2D(SQUARE), frame),
    white: circle(1070.46, 438.737, 32.892, within([2.00001, 0.978859, -1.03582, 1.88931, -52.5714, -6757.31])),
    ball: circle(587.152, -3478.1, 9.673, ball),
    iris: circle(587.152, -3478.1, 9.673, iris),
    pupil: circle(587.152, -3478.1, 6.473, iris),
    eyelid: placed(new Path2D(EYELID), within([1.80244, 0.510158, -0.496262, 1.61974, -88.8402, -6133.92])),
    light: circle(1100.17, 431.125, 7.681, new DOMMatrix([11.6398, 2.38056, -2.59408, 11.0156, -10996.6, -6724.91])),
  };
}

let shapes = null;

function fill(context, shape, colour) {
  context.fillStyle = colour;
  context.fill(shape);
}

function drawEye(context, [x, y]) {
  context.save();
  context.clip(shapes.white);
  fill(context, shapes.white, GREY);
  context.translate(x, y);
  fill(context, shapes.ball, '#000');
  fill(context, shapes.iris, 'rgb(66, 66, 66)');
  fill(context, shapes.pupil, 'rgb(2, 2, 2)');
  context.restore();
  fill(context, shapes.eyelid, '#000');
  // The light moves less than the iris, as on a real eye.
  context.translate(x * 0.6, y * 0.6);
  fill(context, shapes.light, 'rgba(255, 255, 255, .84)');
}

function drawRing(context, ring) {
  context.strokeStyle = GREY;
  context.lineWidth = ring.width;
  context.beginPath();
  context.ellipse(CENTRE.x, ring.y, ring.radiusX, ring.radiusY, 0, 0, Math.PI * 2);
  context.stroke();
}

export function drawEyeIcon(context, size, { scale, look, ring }) {
  shapes ||= createShapes();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, size, size);
  context.save();
  context.scale(size / AREA.width, size / AREA.height);
  context.translate(-AREA.x, -AREA.y);
  fill(context, shapes.square, '#000');
  context.clip(shapes.square);
  context.save();
  if (scale !== 1) {
    context.translate(CENTRE.x, CENTRE.y);
    context.scale(scale, scale);
    context.translate(-EYE_CENTRE.x, -EYE_CENTRE.y);
  }
  drawEye(context, look);
  context.restore();
  if (ring?.width) drawRing(context, ring);
  context.restore();
}
