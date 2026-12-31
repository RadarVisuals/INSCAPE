import { useEffect, useRef, useState } from 'react';
import { readSvgArtwork } from './svgSource.js';
import { svgDocumentViewport, svgFollowsViewport, svgReadsArrowKeys } from './svgDocumentViewport.js';
import { artworkDocumentProjection } from './artworkDocumentProjection.js';
import { runningWorks } from './runningWorks.js';
import './artworkSvg.css';

// Set once this browser refused a blob frame (see the artwork document host).
let openDirectly = false;

export default function ArtworkSvgDocument({ src, title = 'Interactive artwork', className = '', stretch = false, paintOnly = false, visible = true, onReady, onViewport, renderStatus, projection = null }) {
  const frame = useRef(null);
  const loading = useRef(null);
  const nextSource = useRef(0);
  const currentProjection = useRef(projection); currentProjection.current = projection;
  const inspection = useRef(null), nextRequest = useRef(0);
  const readyCallback = useRef(onReady); readyCallback.current = onReady;
  const viewportCallback = useRef(onViewport); viewportCallback.current = onViewport;
  const visibility = useRef(visible); visibility.current = visible;
  const [hostLoad, setHostLoad] = useState(0);
  const [document, setDocument] = useState(null);
  const [status, setStatus] = useState('loading');
  const [attempt, setAttempt] = useState(0);
  // The visitor may start a work that hung the page before.
  const startAnyway = useRef(null);
  const releaseInspection = () => {
    const current = inspection.current;
    frame.current?.contentWindow?.postMessage({ type: 'inscape:release-artwork' }, '*');
    if (!current) return;
    inspection.current = null;
    clearTimeout(current.timer); current.resolve(false);
  };
  useEffect(() => releaseInspection, [src, attempt]);
  useEffect(() => {
    const controller = new AbortController();
    const request = { id: ++nextSource.current, failed: false, sent: false };
    loading.current = request;
    setStatus('loading'); setDocument(null);
    const fail = () => {
      if (loading.current !== request) return;
      request.failed = true;
      controller.abort(); clearTimeout(request.timer);
      setStatus('failed');
    };
    // Bound every step, including a host iframe that never loads. A large work
    // on a slow phone connection may take long, as long as it keeps arriving.
    if (startAnyway.current !== src && runningWorks.hungBefore(src)) {
      request.failed = true;
      setStatus('held');
      return undefined;
    }
    const wait = () => {
      if (loading.current !== request || request.failed) return;
      clearTimeout(request.timer);
      request.timer = setTimeout(fail, 15000);
    };
    wait();
    readSvgArtwork(src, controller.signal, wait).then(svg => {
      if (loading.current !== request || request.failed) return;
      wait();
      const follows = svgFollowsViewport(svg);
      request.steerable = svgReadsArrowKeys(svg);
      viewportCallback.current?.(svgDocumentViewport(svg), follows);
      if (stretch && !follows) {
        svg.setAttribute('width', '100%');
        svg.setAttribute('height', '100%');
        svg.setAttribute('preserveAspectRatio', 'none');
      }
      setDocument({ src, text: new XMLSerializer().serializeToString(svg) });
    }).catch(fail);
    return () => {
      if (loading.current === request) loading.current = null;
      controller.abort(); clearTimeout(request.timer);
      request.gone?.();
    };
  }, [src, attempt, stretch]);
  useEffect(() => {
    const loaded = event => {
      if (event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === 'inscape:artwork-prepared') {
        const current = inspection.current;
        if (current?.frame === event.source && current.requestId === event.data.requestId) {
          clearTimeout(current.timer); current.resolve(true);
        }
      } else if (event.data?.type === 'inscape:artwork-loaded') {
        const request = loading.current;
        if (!request?.sent || request.failed) return;
        clearTimeout(request.timer);
        openDirectly ||= event.data.direct === true;
        const window = event.source;
        window.postMessage({ type: 'inscape:html-artwork-visibility', visible: visibility.current }, '*');
        setStatus('ready');
        readyCallback.current?.({
          releaseInspection,
          beginInspection() { window.postMessage({ type: 'inscape:inspect-artwork' }, '*'); },
          // Only for a work that the arrow keys move.
          steer: request.steerable ? keys => window.postMessage({ type: 'inscape:steer-artwork', keys }, '*') : null,
          setPixelScale(scale) { window.postMessage({ type: 'inscape:artwork-density', scale }, '*'); },
          prepareInspection() {
            if (frame.current?.contentWindow !== window) return Promise.resolve(false);
            if (inspection.current?.frame === window) return inspection.current.promise;
            releaseInspection();
            const current = { frame: window, requestId: ++nextRequest.current };
            current.promise = new Promise(resolve => { current.resolve = resolve; });
            // A failed or unresponsive optimization must not prevent opening.
            current.timer = setTimeout(() => current.resolve(false), 1500);
            inspection.current = current;
            window.postMessage({ type: 'inscape:prepare-artwork', requestId: current.requestId }, '*');
            return current.promise;
          },
        });
      }
    };
    addEventListener('message', loaded);
    return () => removeEventListener('message', loaded);
  }, []);
  useEffect(() => {
    if (!hostLoad || document?.src !== src) return undefined;
    const request = loading.current;
    if (!request || request.failed) return undefined;
    request.sent = true;
    request.gone ||= runningWorks.start(src);
    frame.current.contentWindow.postMessage({ type: 'inscape:artwork-source', sourceId: request.id,
      svg: document.text, direct: openDirectly, visible: visibility.current, projection: artworkDocumentProjection(currentProjection.current) }, '*');
  }, [hostLoad, document, src]);
  useEffect(() => {
    const request = loading.current, value = artworkDocumentProjection(projection);
    if (!hostLoad || !request?.sent || request.failed || value === undefined) return;
    frame.current?.contentWindow?.postMessage({ type: 'inscape:artwork-projection', sourceId: request.id, projection: value }, '*');
  }, [projection, hostLoad]);
  useEffect(() => {
    if (hostLoad) frame.current?.contentWindow?.postMessage({ type: 'inscape:html-artwork-visibility', visible }, '*');
  }, [visible, hostLoad]);
  const retry = () => { startAnyway.current = src; setHostLoad(0); setAttempt(value => value + 1); };
  const statusContent = status !== 'ready' && <span className="artwork-svg-status" role="status" data-artwork-loading={status === 'loading' || undefined}>
    {status === 'loading' ? 'Loading artwork…' : <button type="button" style={{ pointerEvents: 'auto' }}
      onClick={retry}>{status === 'held' ? 'Paused after a crash — start' : 'Artwork unavailable — retry'}</button>}
  </span>;
  return <>
    <iframe key={attempt} ref={frame} data-svg-paint={status} className={`artwork-svg-document ${className}`} tabIndex={paintOnly ? -1 : undefined}
      style={paintOnly ? { pointerEvents: 'none' } : undefined}
      src="/.netlify/functions/artwork-document" title={title} onLoad={() => {
        // Moving a responsive cell can reload its iframe without remounting
        // this component. Every new host document needs the retained source.
        setHostLoad(value => value + 1);
      }}
      sandbox="allow-scripts" referrerPolicy="no-referrer"
      allow="camera 'none'; microphone 'none'; geolocation 'none'; clipboard-read 'none'; clipboard-write 'none'" />
    {statusContent && (renderStatus ? renderStatus(statusContent, status === 'held' ? 'failed' : status, retry, title) : statusContent)}
  </>;
}
