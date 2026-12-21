import { prepareRasterArtwork } from '../src/artwork/prepareRasterArtwork.js';
import { artworkDocumentProjection } from '../src/artwork/artworkDocumentProjection.js';

// An opaque-origin document for self-contained SVG artwork. Network access is
// restricted to the two public LUKSO RPCs used by the supported artwork.
// No wallet bridge, storage access, external scripts or general network access.
export const ARTWORK_DOCUMENT_PATH = '/.netlify/functions/artwork-document';
export const ARTWORK_DOCUMENT_HEADERS = Object.freeze({
  'Content-Type': 'text/html; charset=utf-8',
  'Content-Security-Policy': "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src https://rpc.mainnet.lukso.network https://42.rpc.thirdweb.com; img-src data: blob:; font-src data:; frame-src blob: 'self'; object-src 'none'; base-uri 'none'; form-action 'none'",
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'no-store',
});

// Runs inside the opaque SVG document, where its image cache lives. Preparing
// the same URLs in the outer host does not warm this cache. Only an explicit
// inspection request allocates full-size decodes; ordinary thumbnails do not.
function prepareSvgInspection(prepareRasterArtwork) {
  let density = 1, inspecting = false;
  const rasters = [...document.querySelectorAll('image')]
    .filter(node => /^data:image\/(png|jpe?g|webp)[;,]/i.test(node.href.baseVal)).slice(0, 50)
    .map(node => ({ source: node.href.baseVal, paint: prepareRasterArtwork(node, node.href.baseVal, { scale: density }) }));
  addEventListener('pagehide', () => rasters.forEach(raster => raster.paint.dispose()), { once: true });
  // The joystick of the page presses the arrow keys of the work.
  let pressed = [];
  const steer = keys => {
    const send = (type, code) => document.documentElement.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true, cancelable: true }));
    const released = pressed.filter(code => !keys.includes(code)), added = keys.filter(code => !pressed.includes(code));
    pressed = keys;
    released.forEach(code => send('keyup', code));
    added.forEach(code => send('keydown', code));
  };
  let request = null, pending = null;
  const retained = new Set();
  const prepare = () => {
    if (pending) return pending;
    pending = (async () => {
      const urls = [...new Set(rasters.map(raster => raster.source))]
        .filter(url => /^data:image\/(png|jpe?g|webp)[;,]/i.test(url)).slice(0, 16);
      const images = await Promise.all(urls.map(url => new Promise(resolve => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => resolve(null);
        image.src = url;
      })));
      let pixels = 0;
      const bounded = images.filter(image => {
        const size = image ? image.naturalWidth * image.naturalHeight : 0;
        if (!size || size > 4_000_000 || pixels + size > 20_000_000) return false;
        pixels += size; return true;
      });
      await Promise.allSettled(bounded.map(image => image.decode()));
      if (request !== null) bounded.forEach(image => retained.add(image));
    })().finally(() => { pending = null; });
    return pending;
  };
  addEventListener('message', async event => {
    if (event.source !== parent) return;
    if (event.data?.type === 'inscape:steer-artwork' && Array.isArray(event.data.keys)) {
      steer(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].filter(code => event.data.keys.includes(code))); return;
    }
    if (event.data?.type === 'inscape:inspect-artwork') {
      inspecting = true; rasters.forEach(raster => raster.paint.setScale(Infinity)); return;
    }
    if (event.data?.type === 'inscape:artwork-density') {
      const value = event.data.scale;
      if (Number.isFinite(value) && value > 0 && value <= 64) {
        density = value;
        if (!inspecting) rasters.forEach(raster => raster.paint.setScale(density));
      }
      return;
    }
    if (event.data?.type === 'inscape:release-artwork') {
      request = null; inspecting = false; retained.clear(); rasters.forEach(raster => raster.paint.setScale(density)); return;
    }
    if (event.data?.type !== 'inscape:prepare-artwork' || !Number.isSafeInteger(event.data.requestId)) return;
    const id = request = event.data.requestId;
    try { await prepare(); } catch { /* Preparation is optional; retain the live artwork on failure. */ }
    if (request === id) parent.postMessage({ type: 'inscape:artwork-prepared', requestId: id }, '*');
  });
}

// Safari paints a canvas inside a foreignObject in the wrong place and size
// once the graphics card draws it (webkit.org/b/23113). Only Safari's software
// canvas stays in place, and this option asks for it.
export function keepCanvasInPlace(vendor, Canvas) {
  if (!vendor.startsWith('Apple')) return;
  const { getContext } = Canvas.prototype;
  Canvas.prototype.getContext = function (type, options) {
    return getContext.call(this, type, type === '2d' ? { ...options, willReadFrequently: true } : options);
  };
}

// Some in-app browsers refuse to open a blob address in a frame. This page has
// an ordinary address: it receives the artwork and becomes it.
export const ARTWORK_SVG_PAGE = `<svg xmlns="http://www.w3.org/2000/svg"><script><![CDATA[
addEventListener('message', function receive(event) {
  if (event.source !== parent || event.data?.type !== 'inscape:svg') return;
  removeEventListener('message', receive);
  const svg = document.adoptNode(new DOMParser().parseFromString(event.data.svg, 'image/svg+xml').documentElement);
  document.replaceChild(svg, document.documentElement);
  // A parsed script only runs once it is created again.
  for (const parsed of svg.querySelectorAll('script')) {
    const script = document.createElementNS(parsed.namespaceURI, 'script');
    for (const { name, value } of parsed.attributes) script.setAttribute(name, value);
    script.textContent = parsed.textContent;
    parsed.replaceWith(script);
  }
  // The page itself loaded long ago; the artwork may still wait for this.
  document.dispatchEvent(new Event('DOMContentLoaded'));
  dispatchEvent(new Event('load'));
  parent.postMessage({ type: 'inscape:svg-shown' }, '*');
});
]]></script></svg>`;

// Safari on a phone zooms the whole page on a pinch, even inside a work that
// handles its own pinch. Its gesture events say no to that; pointers still arrive.
const KEEP_PAGE_ZOOM = "for(const type of ['gesturestart','gesturechange'])addEventListener(type,e=>e.preventDefault());";

export const ARTWORK_DOCUMENT_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><title>INSCAPE artwork</title>
<style>html,body,iframe{margin:0;width:100%;height:100%;border:0;overflow:hidden;background:transparent;color-scheme:normal}iframe{display:block}</style>
</head><body><script>
${KEEP_PAGE_ZOOM}
(() => {
  let url, frame, density, visibility, sourceId, projection, markup, started, loaded, direct;
  const readProjection = ${artworkDocumentProjection.toString()};
  const applyProjection = () => {
    if (!frame) return;
    if (!projection) { frame.removeAttribute('style'); return; }
    Object.assign(frame.style, { position: 'absolute', left: '0', top: '0',
      width: projection.width + 'px', height: projection.height + 'px',
      transformOrigin: '0 0', transform: 'matrix(' + projection.matrix.join(',') + ')' });
  };
  const open = (address, onLoad) => {
    frame?.remove();
    frame = document.createElement('iframe');
    frame.title = 'Interactive artwork';
    frame.sandbox = 'allow-scripts';
    frame.referrerPolicy = 'no-referrer';
    // Give the frame its size before the artwork starts: a work may read its
    // window only once.
    applyProjection();
    document.body.append(frame);
    frame.getBoundingClientRect();
    // Only now listen: attaching an empty frame can report a load of its own.
    frame.addEventListener('load', onLoad, {once:true});
    frame.src = address;
  };
  const ready = () => {
    if (density) frame.contentWindow.postMessage(density, '*');
    frame.contentWindow.postMessage(visibility, '*');
    parent.postMessage({type:'inscape:artwork-loaded', direct}, '*');
  };
  // A refused blob frame reports nothing, or loads an empty page.
  const openDirectly = () => {
    if (started) return;
    direct = true;
    open(location.pathname + '?svg', () => frame.contentWindow.postMessage({ type: 'inscape:svg', svg: markup }, '*'));
  };
  addEventListener('message', event => {
    if (event.source === frame?.contentWindow && event.data?.type === 'inscape:artwork-started' && !direct) {
      started = true;
      if (loaded) ready();
      return;
    }
    if (event.source === frame?.contentWindow && event.data?.type === 'inscape:svg-shown' && direct) { ready(); return; }
    if (event.source === parent && event.data?.type === 'inscape:artwork-projection') {
      if (!Number.isSafeInteger(sourceId) || event.data.sourceId !== sourceId) return;
      const value = readProjection(event.data.projection);
      if (value !== undefined) { projection = value; applyProjection(); }
      return;
    }
    if (event.source === frame?.contentWindow && event.data?.type === 'inscape:artwork-prepared'
      && Number.isSafeInteger(event.data.requestId)) {
      parent.postMessage({ type: 'inscape:artwork-prepared', requestId: event.data.requestId }, '*'); return;
    }
    if (event.source === parent && ['inscape:prepare-artwork', 'inscape:release-artwork', 'inscape:artwork-density', 'inscape:inspect-artwork', 'inscape:steer-artwork'].includes(event.data?.type)) {
      if (event.data.type === 'inscape:artwork-density') density = event.data;
      frame?.contentWindow.postMessage(event.data, '*'); return;
    }
    if (event.source === parent && event.data?.type === 'inscape:html-artwork-visibility') {
      if (typeof event.data.visible !== 'boolean') return;
      visibility = { type: 'inscape:html-artwork-visibility', visible: event.data.visible };
      frame?.contentWindow.postMessage(visibility, '*'); return;
    }
    if (event.source !== parent || event.data?.type !== 'inscape:artwork-source'
      || typeof event.data.svg !== 'string' || event.data.svg.length > 8 * 1024 * 1024 || url) return;
    visibility ||= { type: 'inscape:html-artwork-visibility', visible: event.data.visible !== false };
    sourceId = event.data.sourceId;
    projection = readProjection(event.data.projection);
    const svg = new DOMParser().parseFromString(event.data.svg, 'image/svg+xml');
    const preparation = svg.createElementNS('http://www.w3.org/2000/svg', 'script');
    preparation.textContent = ${JSON.stringify(`(${prepareSvgInspection.toString()})(${prepareRasterArtwork.toString()});`)};
    svg.documentElement.append(preparation);
    const start = svg.createElementNS('http://www.w3.org/2000/svg', 'script');
    start.textContent = (event.data.svg.includes('foreignObject') ? ${JSON.stringify(`(${keepCanvasInPlace.toString()})(navigator.vendor, HTMLCanvasElement);`)} : '')
      + ${JSON.stringify(KEEP_PAGE_ZOOM)} + "document.currentScript.remove();parent.postMessage({type:'inscape:artwork-started'},'*')";
    svg.documentElement.prepend(start);
    markup = new XMLSerializer().serializeToString(svg);
    url = URL.createObjectURL(new Blob([markup], {type:'image/svg+xml'}));
    // Refused once in this visit: do not try and wait again.
    if (event.data.direct === true) { openDirectly(); return; }
    open(url, () => { loaded = true; if (started) ready(); });
    setTimeout(openDirectly, 2000);
  });
  addEventListener('pagehide', () => { if (url) URL.revokeObjectURL(url); });
})();
</script></body></html>`;

export const artworkDocumentResponse = query => query === 'svg'
  ? { headers: { ...ARTWORK_DOCUMENT_HEADERS, 'Content-Type': 'image/svg+xml; charset=utf-8' }, body: ARTWORK_SVG_PAGE }
  : { headers: ARTWORK_DOCUMENT_HEADERS, body: ARTWORK_DOCUMENT_HTML };

export function artworkDocumentHostPlugin() {
  const install = server => {
    server.middlewares.use((request, response, next) => {
      const [path, query] = request.url?.split('?') || [];
      if (path !== ARTWORK_DOCUMENT_PATH) return next();
      const { headers, body } = artworkDocumentResponse(query);
      for (const [name, value] of Object.entries(headers)) response.setHeader(name, value);
      response.end(body);
    });
  };
  return { name: 'artwork-document-host', configureServer: install, configurePreviewServer: install };
}
