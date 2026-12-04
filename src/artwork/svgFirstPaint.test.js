import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSvgFirstPaintPool,
  decodeSvgFirstPaint,
  paintSvgFirstPaint,
  FIRST_PAINT_MAX_SIDE,
  FIRST_PAINT_MAX_SOURCES,
} from './svgFirstPaint.js';

const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};
const settle = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};
const preview = name => ({
  name,
  disposals: 0,
  dispose() {
    this.disposals++;
  },
});

test('Gallery copies share one decoded first paint until their last consumer leaves', async () => {
  const pending = deferred(),
    calls = [],
    notifications = [];
  const pool = createSvgFirstPaintPool((src, signal) => {
    calls.push({ src, signal });
    return pending.promise;
  });
  const leaveA = pool.subscribe('a.svg', () => notifications.push('a'));
  const leaveB = pool.subscribe('a.svg', () => notifications.push('b'));
  await settle();
  assert.equal(calls.length, 1);
  assert.equal(pool.get('a.svg'), null);
  const ready = preview('ready');
  pending.resolve(ready);
  await settle();
  assert.equal(pool.get('a.svg'), ready);
  assert.deepEqual(notifications, ['a', 'b']);
  leaveA();
  leaveA();
  assert.equal(ready.disposals, 0);
  assert.equal(calls[0].signal.aborted, false);
  leaveB();
  assert.equal(ready.disposals, 1);
  assert.equal(calls[0].signal.aborted, true);
  assert.equal(pool.get('a.svg'), null, 'No idle first-paint cache remains');
});

test('a late decode cannot replace a remounted source or revive a disposed preview', async () => {
  const attempts = [];
  const pool = createSvgFirstPaintPool((src, signal) => {
    const pending = deferred();
    attempts.push({ ...pending, signal });
    return pending.promise;
  });
  let notified = 0;
  const leaveOld = pool.subscribe('same.svg', () => notified++);
  await settle();
  leaveOld();
  const leaveNew = pool.subscribe('same.svg', () => notified++);
  await settle();
  const old = preview('old');
  attempts[0].resolve(old);
  await settle();
  assert.equal(old.disposals, 1);
  assert.equal(pool.get('same.svg'), null);
  assert.equal(notified, 0);
  const fresh = preview('fresh');
  attempts[1].resolve(fresh);
  await settle();
  assert.equal(pool.get('same.svg'), fresh);
  assert.equal(notified, 1);
  leaveNew();
  assert.equal(fresh.disposals, 1);
});

test('one SVG shares matching native viewports without reusing a differently stretched first paint', async () => {
  const calls = [];
  const pool = createSvgFirstPaintPool(async (src, signal, viewport) => {
    calls.push(viewport);
    return preview(`${viewport.width}:${viewport.height}`);
  });
  const wide = { width: 280, height: 120 },
    tall = { width: 280, height: 240 };
  const leave = [
    pool.subscribe('same.svg', () => {}, wide),
    pool.subscribe('same.svg', () => {}, { ...wide }),
    pool.subscribe('same.svg', () => {}, tall),
  ];
  await settle();
  assert.equal(calls.length, 2);
  assert.equal(pool.get('same.svg', wide).name, '280:120');
  assert.equal(pool.get('same.svg', tall).name, '280:240');
  const retained = pool.get('same.svg', tall);
  leave[0]();
  leave[1]();
  assert.equal(pool.get('same.svg', wide), null);
  assert.equal(pool.get('same.svg', tall), retained);
  leave[2]();
  assert.equal(retained.disposals, 1);
});

test('distinct first-paint sources are bounded and a departed owner releases capacity', async () => {
  const calls = [];
  const pool = createSvgFirstPaintPool(async src => {
    calls.push(src);
    return preview(src);
  });
  const leave = Array.from({ length: FIRST_PAINT_MAX_SOURCES }, (_, i) =>
    pool.subscribe(`${i}.svg`, () => {})
  );
  const rejected = pool.subscribe('overflow.svg', () => {});
  await settle();
  assert.equal(calls.length, FIRST_PAINT_MAX_SOURCES);
  assert.equal(pool.get('overflow.svg'), null);
  leave[0]();
  const admitted = pool.subscribe('overflow.svg', () => {});
  await settle();
  assert.equal(pool.get('overflow.svg').name, 'overflow.svg');
  leave.forEach(dispose => dispose());
  rejected();
  admitted();
});

test('failed or timed-out preparation never advertises readiness and can be recreated', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const pending = deferred();
  let signal,
    notifications = 0;
  const pool = createSvgFirstPaintPool((src, current) => {
    signal = current;
    return pending.promise;
  });
  const leave = pool.subscribe('slow.svg', () => notifications++);
  await settle();
  t.mock.timers.tick(15000);
  assert.equal(signal.aborted, true);
  const late = preview('late');
  pending.resolve(late);
  await settle();
  assert.equal(late.disposals, 1);
  assert.equal(pool.get('slow.svg'), null);
  assert.equal(notifications, 0);
  leave();
  let attempts = 0,
    rejectedSignal;
  const failing = createSvgFirstPaintPool(async (src, signal) => {
    rejectedSignal = signal;
    if (!attempts++) throw Error('decode failed');
    return preview('recovered');
  });
  const first = failing.subscribe('retry.svg', () => notifications++);
  await settle();
  assert.equal(failing.get('retry.svg'), null);
  assert.equal(rejectedSignal.aborted, true, 'An early read rejection aborts any still-open fetch body');
  first();
  const second = failing.subscribe('retry.svg', () => notifications++);
  await settle();
  assert.equal(failing.get('retry.svg').name, 'recovered');
  assert.equal(notifications, 1);
  second();
});

function decoderFixture({ width = 3000, height = 1500, drawError = false, context = true } = {}) {
  const images = [],
    draws = [],
    canvases = [];
  const canvas = {
    getContext: () =>
      context && {
        drawImage: (...args) => {
          if (drawError) throw Error('draw failed');
          draws.push(args);
        },
      },
  };
  class Image {
    constructor() {
      this.naturalWidth = width;
      this.naturalHeight = height;
      this.pending = deferred();
      images.push(this);
    }
    decode() {
      return this.pending.promise;
    }
    removeAttribute(name) {
      if (name === 'src') this.src = null;
    }
  }
  const environment = {
    Image,
    document: {
      createElement(name) {
        assert.equal(name, 'canvas');
        canvases.push(canvas);
        return canvas;
      },
    },
  };
  return { environment, images, draws, canvases, canvas };
}

test('first paint exposes bounded static pixels after SVG decode and draw, without encoding', async () => {
  const fixture = decoderFixture(),
    controller = new AbortController();
  let completed = false;
  const result = decodeSvgFirstPaint('<svg/>', controller.signal, fixture.environment).then(value => {
    completed = true;
    return value;
  });
  assert.equal(completed, false);
  assert.equal(fixture.images[0].src, 'data:image/svg+xml;charset=utf-8,%3Csvg%2F%3E');
  assert.equal(fixture.draws.length, 0);
  assert.equal(fixture.canvases.length, 0);
  fixture.images[0].pending.resolve();
  const ready = await result;
  assert.deepEqual([ready.width, ready.height], [FIRST_PAINT_MAX_SIDE, FIRST_PAINT_MAX_SIDE / 2]);
  assert.equal(ready.canvas, fixture.canvas);
  assert.deepEqual(fixture.draws[0].slice(1), [0, 0, 512, 256]);
  assert.equal(fixture.images.length, 1, 'No second image decode or encoded-image URL exists');
  assert.equal(fixture.images[0].src, null);
  ready.dispose();
  ready.dispose();
  assert.deepEqual([ready.canvas.width, ready.canvas.height], [0, 0]);
});

test('cancelling SVG decode releases its image source and ignores late completion', async () => {
  const fixture = decoderFixture(),
    controller = new AbortController();
  const result = decodeSvgFirstPaint('<svg/>', controller.signal, fixture.environment);
  controller.abort();
  await assert.rejects(result, { name: 'AbortError' });
  fixture.images[0].pending.resolve();
  await settle();
  assert.equal(fixture.images[0].src, null);
  assert.equal(fixture.canvases.length, 0);
});

test('decode, dimension and paint failures release every allocated source resource', async () => {
  const broken = decoderFixture();
  const failed = decodeSvgFirstPaint('<broken/>', new AbortController().signal, broken.environment);
  broken.images[0].pending.reject(Error('invalid SVG'));
  await assert.rejects(failed, /invalid SVG/);
  assert.equal(broken.canvases.length, 0);
  for (const options of [{ width: 0 }, { width: Infinity }, { context: false }, { drawError: true }]) {
    const fixture = decoderFixture(options);
    const result = decodeSvgFirstPaint('<svg/>', new AbortController().signal, fixture.environment);
    fixture.images[0].pending.resolve();
    await assert.rejects(result);
    assert.equal(fixture.images[0].src, null);
    if (fixture.canvases.length) assert.deepEqual([fixture.canvas.width, fixture.canvas.height], [0, 0]);
  }
});

test('a source cancelled before decoding allocates no image or canvas', async () => {
  const fixture = decoderFixture(),
    controller = new AbortController();
  controller.abort();
  await assert.rejects(decodeSvgFirstPaint('<svg/>', controller.signal, fixture.environment), {
    name: 'AbortError',
  });
  assert.equal(fixture.images.length, 0);
  assert.equal(fixture.canvases.length, 0);
});

test('a display copy marks only completed paint and releases pixels before replacement or unmount', () => {
  const snapshots = ['A', 'B', 'A'].map(name => ({
    canvas: { name, width: 512, height: 256 },
    width: 512,
    height: 256,
  }));
  const draws = [],
    canvas = {
      dataset: { svgFirstPaint: 'stale' },
      getContext: () => ({
        drawImage(source, ...args) {
          assert.equal(
            canvas.dataset.svgFirstPaint,
            undefined,
            'Old readiness is cleared before painting another source'
          );
          draws.push([source.name, ...args]);
        },
      }),
    };
  let release = () => {};
  for (const snapshot of snapshots) {
    release();
    release = paintSvgFirstPaint(canvas, snapshot);
    assert.equal(canvas.dataset.svgFirstPaint, 'ready');
    assert.deepEqual([canvas.width, canvas.height], [512, 256]);
  }
  assert.deepEqual(draws, [
    ['A', 0, 0],
    ['B', 0, 0],
    ['A', 0, 0],
  ]);
  release();
  release();
  assert.equal(canvas.dataset.svgFirstPaint, undefined);
  assert.deepEqual([canvas.width, canvas.height], [0, 0]);
  assert.equal(snapshots[0].canvas.width, 512, 'A display copy never disposes the shared source');
});

test('display copies reject oversized or disposed snapshots and never advertise failed paint', () => {
  const canvas = {
    dataset: {},
    getContext: () => ({
      drawImage() {
        throw Error('draw failed');
      },
    }),
  };
  for (const snapshot of [
    { width: 513, height: 1, canvas: { width: 513, height: 1 } },
    { width: 512, height: 256, canvas: { width: 0, height: 0 } },
    { width: 0, height: 256, canvas: { width: 0, height: 256 } },
    { width: 512, height: 256, canvas: { width: 512, height: 256 } },
  ]) {
    paintSvgFirstPaint(canvas, snapshot);
    assert.equal(canvas.dataset.svgFirstPaint, undefined);
    assert.deepEqual([canvas.width, canvas.height], [0, 0]);
  }
  canvas.getContext = () => null;
  paintSvgFirstPaint(canvas, { width: 1, height: 1, canvas: { width: 1, height: 1 } });
  assert.equal(canvas.dataset.svgFirstPaint, undefined);
  assert.deepEqual([canvas.width, canvas.height], [0, 0]);
});
