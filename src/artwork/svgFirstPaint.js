// Temporary Gallery first paint, not authored content or a replacement for the
// isolated document. Image-mode decoding cannot execute scripts; a canvas copy
// freezes its first frame without waiting for an idle image-encoding task.
export const FIRST_PAINT_MAX_SIDE = 512;
export const FIRST_PAINT_MAX_SOURCES = 64;

const aborted = signal => {
  if (signal.aborted) throw signal.reason || new DOMException('Aborted', 'AbortError');
};

function cancellable(promise, signal) {
  return new Promise((resolve, reject) => {
    const cancel = () => reject(signal.reason || new DOMException('Aborted', 'AbortError'));
    if (signal.aborted) cancel();
    else signal.addEventListener('abort', cancel, { once: true });
    Promise.resolve(promise)
      .then(resolve, reject)
      .finally(() => signal.removeEventListener('abort', cancel));
  });
}

export async function decodeSvgFirstPaint(svg, signal, environment = globalThis) {
  aborted(signal);
  const { Image, document } = environment;
  const image = new Image();
  let canvas,
    committed = false;
  try {
    image.decoding = 'async';
    // Stable image-mode source identity lets the browser reuse its decoded SVG
    // on neighborhood re-entry. No live document or application idle cache is kept.
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await cancellable(image.decode(), signal);
    aborted(signal);
    if (!(image.naturalWidth > 0 && image.naturalHeight > 0))
      throw new Error('Invalid SVG preview dimensions');
    const scale = Math.min(1, FIRST_PAINT_MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    if (!Number.isFinite(width + height)) throw new Error('Invalid SVG preview dimensions');
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('SVG preview unavailable');
    context.drawImage(image, 0, 0, width, height);
    committed = true;
    return {
      canvas,
      width,
      height,
      dispose() {
        canvas.width = 0;
        canvas.height = 0;
      },
    };
  } finally {
    image.removeAttribute('src');
    if (!committed && canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}

// Each projected copy owns only these bounded display pixels. The ready marker
// follows the synchronous draw, so scroll observers never count an empty canvas.
export function paintSvgFirstPaint(canvas, snapshot) {
  const release = () => {
    delete canvas.dataset.svgFirstPaint;
    canvas.width = 0;
    canvas.height = 0;
  };
  release();
  const { width, height } = snapshot;
  if (
    ![width, height].every(value => Number.isInteger(value) && value > 0 && value <= FIRST_PAINT_MAX_SIDE) ||
    snapshot.canvas.width !== width ||
    snapshot.canvas.height !== height
  )
    return release;
  try {
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) {
      release();
      return release;
    }
    context.drawImage(snapshot.canvas, 0, 0);
    canvas.dataset.svgFirstPaint = 'ready';
  } catch {
    release();
  }
  return release;
}

// Copies of one nearby work share one decoded first frame. There is no idle
// cache: the last mounted consumer aborts work and releases its shared pixels.
export function createSvgFirstPaintPool(
  prepare,
  { maximumSources = FIRST_PAINT_MAX_SOURCES, timeoutMs = 15000 } = {}
) {
  const entries = new Map();
  let count = 0;
  const variant = viewport => (viewport ? `${viewport.width}:${viewport.height}` : '');
  return {
    get: (src, viewport) => entries.get(src)?.get(variant(viewport))?.preview || null,
    subscribe(src, onChange, viewport) {
      const key = variant(viewport);
      const variants = entries.get(src) || new Map();
      let entry = variants.get(key);
      if (!entry) {
        if (!src || count >= maximumSources) return () => {};
        const controller = new AbortController();
        entry = { controller, consumers: new Set(), preview: null };
        variants.set(key, entry);
        entries.set(src, variants);
        count++;
        entry.timer = setTimeout(() => controller.abort(), timeoutMs);
        Promise.resolve()
          .then(() => prepare(src, controller.signal, viewport))
          .then(preview => {
            if (entries.get(src)?.get(key) !== entry || controller.signal.aborted) {
              preview.dispose();
              return;
            }
            entry.preview = preview;
            for (const consumer of entry.consumers) consumer();
          })
          .catch(() => {
            /* Optional first paint never changes live-document failure or retry. */
            controller.abort();
          })
          .finally(() => clearTimeout(entry.timer));
      }
      entry.consumers.add(onChange);
      return () => {
        entry.consumers.delete(onChange);
        if (entry.consumers.size || entries.get(src)?.get(key) !== entry) return;
        variants.delete(key);
        count--;
        if (!variants.size) entries.delete(src);
        clearTimeout(entry.timer);
        entry.controller.abort();
        entry.preview?.dispose();
      };
    },
  };
}
