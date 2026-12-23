// Hands a WebGL canvas's memory back once the canvas has left the page. A
// browser keeps only a few such contexts and frees a lost page's own late, so
// going quickly from page to page would pile them up. The wait is for React,
// which in development stops and starts a component again on the same canvas.
export function releaseCanvas(canvas, gl) {
  setTimeout(() => {
    if (!canvas.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext();
  });
}
