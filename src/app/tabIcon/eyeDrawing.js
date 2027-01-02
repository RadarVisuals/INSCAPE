// Draws the eye of public/assets/brand/inscape-eye.svg on a canvas, so its iris
// can move. The shapes and numbers are those of that file.
const WHITE = 'M1681.61,823.521c30.549,109.893 35.452,228.607 9.293,347.68'
  + 'c-85.588,389.592 -471.494,636.446 -861.236,550.909'
  + 'c-247.236,-54.261 -437.005,-229.33 -520.877,-449.553'
  + 'c63.581,-205.255 356.151,-442.172 654.932,-512.254'
  + 'c254.513,-59.699 540.736,22.022 717.888,63.218Z';
const BALL = 'M1091.26,550.678c265.305,-15.069 492.928,188.006 507.991,453.206'
  + 'c15.063,265.2 -188.102,492.742 -453.407,507.811'
  + 'c-265.305,15.069 -492.928,-188.006 -507.99,-453.206'
  + 'c-15.063,-265.2 188.101,-492.742 453.406,-507.811Z';
const FAR_HILL = 'M760 1330C940 1300 1060 1180 1190 1105C1300 1045 1400 1020 1500 1010V1420H760Z';
const NEAR_HILL = 'M760 965C880 980 960 1050 1050 1130C1150 1215 1290 1262 1500 1262V1420H760Z';
const IRIS_RING = 'M1110.71,638.782c216.66,-12.306 402.547,153.534 414.847,370.108'
  + 'c12.301,216.574 -153.612,402.395 -370.271,414.701'
  + 'c-216.66,12.306 -402.547,-153.534 -414.848,-370.108'
  + 'c-12.301,-216.574 153.613,-402.395 370.272,-414.701Z'
  + 'm3.84,67.605c-179.34,10.187 -316.689,163.987 -306.506,343.256'
  + 'c10.182,179.269 164.062,316.529 343.402,306.343'
  + 'c179.34,-10.186 316.688,-163.987 306.506,-343.256'
  + 'c-10.182,-179.269 -164.062,-316.529 -343.402,-306.343Z';
const MOON = 'M1267.43,773.699c36.886,7.544 60.158,42.01 51.938,76.917'
  + 'c-8.221,34.908 -44.841,57.124 -81.727,49.581'
  + 'c-36.886,-7.544 -60.158,-42.01 -51.938,-76.918'
  + 'c8.221,-34.907 44.841,-57.124 81.727,-49.58Z';

const LIGHT = '#b9b9b9';
const SHADOW = '#626262';
const CIRCLE = { x: 982, y: 1007, radius: 905 };
const PUPIL = { x: 1133, y: 1031, radius: 345 };

const circle = ({ x, y, radius }) => {
  const shape = new Path2D();
  shape.arc(x, y, radius, 0, Math.PI * 2);
  return shape;
};

const createShapes = () => ({
  circle: circle(CIRCLE),
  pupil: circle(PUPIL),
  white: new Path2D(WHITE),
  ball: new Path2D(BALL),
  farHill: new Path2D(FAR_HILL),
  nearHill: new Path2D(NEAR_HILL),
  irisRing: new Path2D(IRIS_RING),
  moon: new Path2D(MOON),
});

let shapes = null;

function fill(context, shape, colour) {
  context.fillStyle = colour;
  context.fill(shape);
}

function drawEye(context, [x, y]) {
  fill(context, shapes.white, LIGHT);
  context.save();
  context.translate(x, y);
  fill(context, shapes.ball, '#000');
  context.save();
  context.clip(shapes.pupil);
  fill(context, shapes.farHill, SHADOW);
  fill(context, shapes.nearHill, LIGHT);
  context.restore();
  fill(context, shapes.irisRing, SHADOW);
  context.restore();
  // The moon moves less than the iris, as the light on a real eye.
  context.translate(x * 0.6, y * 0.6);
  fill(context, shapes.moon, '#fff');
}

function drawRing(context, ring) {
  context.strokeStyle = LIGHT;
  context.lineWidth = ring.width;
  context.stroke(circle({ ...CIRCLE, radius: ring.radius }));
}

export function drawEyeIcon(context, size, { scale, look, ring }) {
  shapes ||= createShapes();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, size, size);
  context.save();
  context.scale(size / (CIRCLE.radius * 2), size / (CIRCLE.radius * 2));
  context.translate(CIRCLE.radius - CIRCLE.x, CIRCLE.radius - CIRCLE.y);
  fill(context, shapes.circle, '#000');
  context.clip(shapes.circle);
  context.save();
  context.translate(CIRCLE.x, CIRCLE.y);
  context.scale(scale, scale);
  context.translate(-CIRCLE.x, -CIRCLE.y);
  drawEye(context, look);
  context.restore();
  if (ring?.width) drawRing(context, ring);
  context.restore();
}
