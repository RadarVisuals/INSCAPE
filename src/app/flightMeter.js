// TEMPORARY (branch mobiel-gallery): open the Gallery with ?meter=1 to see, on
// screen, what happens while a scape flies from the grid into the viewer. Only
// for diagnosing Safari; remove before merging.
const lines = [];
const start = performance.now();
let panel = null;

const round = value => Math.round(value);
const box = element => {
  if (!element?.isConnected) return '-';
  const rect = element.getBoundingClientRect();
  return `${round(rect.left)},${round(rect.top)} ${round(rect.width)}x${round(rect.height)}`;
};

function write(text) {
  lines.push(`${String(round(performance.now() - start)).padStart(6)} ${text}`);
  if (lines.length > 64) return;
  if (panel) panel.textContent = lines.join('\n');
}

function watchFrames(duration = 900) {
  const end = performance.now() + duration;
  let last = '';
  const step = () => {
    const flight = document.querySelector('.owner-canvas-journey');
    const art = flight?.querySelector('.composition-overview-canvas');
    const viewer = document.querySelector('.composition-explorer-viewport');
    const live = viewer?.querySelector(':scope > .composition-overview-preview .composition-overview-canvas');
    const active = document.getAnimations().filter(animation => animation.playState === 'running');
    const pseudo = active.filter(animation => animation.effect?.pseudoElement).length;
    const named = [...new Set(active.filter(animation => !animation.effect?.pseudoElement)
      .map(animation => String(animation.effect?.target?.className?.baseVal ?? animation.effect?.target?.className ?? '').replace(/composition-overview-|owner-canvas-/gu, '').split(' ')[0].slice(0, 10)))];
    const running = `${pseudo ? `vt${pseudo} ` : ''}${named.join(',')}${active[0] ? '@' + round(active[0].currentTime) : ''}`;
    const state = `${active.length ? `[${running}] ` : ''}F ${box(flight)} A ${box(art)} | V ${box(viewer)} L ${box(live)} o${live ? getComputedStyle(live.closest('.composition-overview-preview')).opacity : '-'}`;
    if (state !== last) write(state);
    last = state;
    if (performance.now() < end) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function startFlightMeter() {
  panel = document.createElement('pre');
  Object.assign(panel.style, { position: 'fixed', left: '0', right: '0', bottom: '0', zIndex: '99999', margin: '0', padding: '4px',
    maxHeight: '62vh', overflow: 'hidden', background: 'rgba(0,0,0,.82)', color: '#7CFC9A', font: '8px/1.2 var(--font-technical)', pointerEvents: 'none', whiteSpace: 'pre-wrap' });
  document.body.append(panel);
  write(`meter on, ${innerWidth}x${innerHeight}, vv ${round(visualViewport?.height || 0)}`);
  addEventListener('resize', () => write(`window resize ${innerWidth}x${innerHeight} vv ${round(visualViewport?.height || 0)}`));
  visualViewport?.addEventListener('resize', () => write(`visualViewport ${round(visualViewport.width)}x${round(visualViewport.height)}`));
  addEventListener('click', () => { lines.length = 0; write('click'); watchFrames(1600); }, true);
  const animate = Element.prototype.animate;
  Element.prototype.animate = function (keyframes, options) {
    const name = String(this.className?.baseVal ?? this.className).split(' ')[0];
    if (/journey|overview-canvas|overview-preview/u.test(name)) {
      const ends = [keyframes[0], keyframes[keyframes.length - 1]].map(frame => frame.transform || `${frame.left},${frame.top} ${frame.width || ''}`);
      write(`animate ${name} ${options?.duration}ms ${ends.join(' -> ')}`);
    }
    return animate.call(this, keyframes, options);
  };
  new MutationObserver(records => {
    for (const record of records) {
      const target = record.target;
      if (record.type === 'attributes' && target.classList?.contains('composition-explorer-viewport')) write(`camera ${Number(target.dataset.cameraScale).toFixed(3)} @ ${round(target.dataset.cameraX)},${round(target.dataset.cameraY)}`);
      if (record.type === 'attributes' && record.attributeName === 'data-layout') write(`layout ${target.dataset.layout}`);
      for (const node of record.addedNodes) if (node.classList?.contains('owner-canvas-journey')) write(`flight mounted ${box(node)}`);
      for (const node of record.removedNodes) if (node.classList?.contains?.('owner-canvas-journey') || node.querySelector?.('.owner-canvas-journey')) write('flight removed');
    }
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-camera-scale', 'data-layout'] });
  if (document.startViewTransition) {
    const begin = document.startViewTransition.bind(document);
    document.startViewTransition = options => {
      write('view transition start');
      const transition = begin(options);
      transition.ready.then(() => {
        for (const animation of document.documentElement.getAnimations({ subtree: true })) {
          const target = animation.effect?.pseudoElement;
          if (!target) continue;
          const frames = animation.effect.getKeyframes();
          const ends = [frames[0], frames[frames.length - 1]].map(frame => frame.transform || frame.width && `${frame.width}x${frame.height}` || frame.opacity || '');
          write(`vt ${target} ${animation.animationName || ''} ${round(animation.effect.getTiming().duration)}ms ${ends.join(' -> ')}`);
        }
      }, () => {});
      transition.finished.then(() => write('view transition end'), () => write('view transition skipped'));
      return transition;
    };
  } else write('no view transitions');
}
