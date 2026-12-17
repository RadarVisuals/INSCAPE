// A route snapshot can be released when the first visible artwork has real pixels
// or its error UI. Off-screen artwork and later edits keep their own lifecycle.
export function intersectsViewport(node, clip) {
  const box = node.getBoundingClientRect();
  return box.width > 0 && box.height > 0 && box.right > Math.max(0, clip.left)
    && box.left < Math.min(innerWidth, clip.right) && box.bottom > Math.max(0, clip.top)
    && box.top < Math.min(innerHeight, clip.bottom);
}

// maxWaitMs releases the screen anyway, so one broken or slow artwork can't
// hold the whole page back; that artwork keeps its own loading state.
export function observeInitialArtwork(root, onReady, { maxWaitMs = 0 } = {}) {
  let done = false;
  let timer = null;
  const release = () => {
    if (done) return;
    done = true;
    observer.disconnect();
    clearTimeout(timer);
    onReady();
  };
  const check = () => {
    if (root.querySelector('[data-artwork-module-pending]')) return;
    const clip = root.getBoundingClientRect();
    for (const node of root.querySelectorAll('[data-preview-paint="pending"], .image-module__artwork[data-media-state="loading"], [data-svg-artwork-host]')) {
      if (node.closest('[data-editor-hidden], [data-space-canvas-hidden]') || !intersectsViewport(node, clip)) continue;
      if (node.hasAttribute('data-svg-artwork-host') && node.querySelector('[data-svg-paint="ready"], [data-svg-paint="failed"]')) continue;
      return;
    }
    release();
  };
  const observer = new MutationObserver(check);
  observer.observe(root, { childList: true, subtree: true, attributes: true,
    attributeFilter: ['data-media-state', 'data-svg-paint', 'data-preview-paint', 'data-editor-hidden', 'data-space-canvas-hidden'] });
  if (maxWaitMs > 0) timer = setTimeout(release, maxWaitMs);
  check();
  return () => {
    done = true;
    observer.disconnect();
    clearTimeout(timer);
  };
}

export function markPreviewPainted(event) {
  event.currentTarget.dataset.previewPaint = 'ready';
}
