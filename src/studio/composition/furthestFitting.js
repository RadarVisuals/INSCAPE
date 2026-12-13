// Contents can need more room than a slider or drag knows about. Instead of
// failing, an edit then stops at the last whole value between `from` (which
// fits) and `to` where `fits` still holds. Returns `from` when nothing does.
export function furthestFitting(from, to, fits) {
  if (fits(to)) return to;
  let good = from, bad = to;
  while (Math.abs(bad - good) > 1) {
    const middle = Math.round((good + bad) / 2);
    if (fits(middle)) good = middle; else bad = middle;
  }
  return good;
}

// `fits` for an edit that throws when it does not fit.
export const succeeds = edit => value => {
  try { edit(value); return true; } catch { return false; }
};
