// Keep references after DOM removal so tests can prove backing stores are freed.
export function observeSvgFirstPaint() {
  const sources = new Set(),
    copies = new Set();
  window.svgFirstPaintPixels = { sources, copies };
  const draw = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function (source, ...args) {
    if (source instanceof HTMLImageElement && source.src.startsWith('data:image/svg+xml'))
      sources.add(this.canvas);
    if (sources.has(source)) copies.add(this.canvas);
    return draw.call(this, source, ...args);
  };
}
