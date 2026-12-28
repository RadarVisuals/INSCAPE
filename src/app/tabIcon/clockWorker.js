// A page's own timers drop to one tick a second in a background tab, where the
// eye has to be seen. A worker keeps its pace.
setInterval(() => postMessage(null), 33);
