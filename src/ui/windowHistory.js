// Lets the browser's back button close what is open over a page, instead of
// leaving that page. Everything open here is one step in the browser's history,
// at the same address: `inscapeWindow` in its state counts them.
export function createWindowHistory(host) {
  const open = [];
  let scheduled = false, leaving = false;
  const steps = () => host.history.state?.inscapeWindow || 0;
  // Brings the history in line with what is open. It waits until everything
  // that opens and closes together has done so.
  const settle = () => {
    scheduled = false;
    if (leaving) return;
    if (steps() > open.length) {
      leaving = true;
      host.history.go(open.length - steps());
    }
    while (steps() < open.length) host.history.pushState({ ...host.history.state, inscapeWindow: steps() + 1 }, '');
  };
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    host.setTimeout(settle);
  };
  host.addEventListener('popstate', () => {
    // A step back that was ours closes nothing more.
    if (leaving) leaving = false;
    else open.push(...open.splice(steps()).reverse().filter(item => item.close() === false).reverse());
    schedule();
  });
  // After a reload nothing is open yet, while the history still has its steps.
  schedule();
  // `close` is called when the visitor goes back. It returns false to stay open,
  // and then keeps its step. Returns what to call when it
  // closed in any other way.
  return close => {
    const item = { close };
    open.push(item);
    schedule();
    return () => {
      const index = open.indexOf(item);
      if (index < 0) return;
      open.splice(index, 1);
      schedule();
    };
  };
}
