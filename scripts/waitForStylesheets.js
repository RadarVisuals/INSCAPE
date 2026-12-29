const HELPER = '\0vite/preload-helper.js';
const PIECES = [
  // Asked for before: wait for that stylesheet as well.
  ['if (dep in seen) return;', 'if (dep in seen) return seen[dep];'],
  // Only the first to ask reports a stylesheet that does not come. The others
  // would otherwise fail on it again and again, long after the first did.
  ['return new Promise((res, rej) => {', 'const arrival = new Promise((res, rej) => {'],
  [/(Unable to preload CSS for \$\{dep\}`\)\)\s*\);\s*\}\);)/u, '$1\n          seen[dep] = arrival.catch(() => {});\n          return arrival;'],
];

export function waitForEveryStylesheet(code) {
  return PIECES.reduce((result, [piece, replacement]) => {
    if (result.split(piece).length !== (piece instanceof RegExp ? 3 : 2)) {
      throw new Error('Vite loads parts of the app in another way now. Check that a part still waits for a stylesheet that another part asked for (scripts/waitForStylesheets.js).');
    }
    return result.replace(piece, replacement);
  }, code);
}

// Vite loads a part of the app together with its stylesheets, but does not wait
// for a stylesheet that another part already asked for. Two parts asked for at
// once could so be drawn without their styles, and measure boxes without a size.
export function waitForStylesheetsPlugin() {
  let found = false;
  return {
    name: 'inscape-wait-for-stylesheets',
    apply: 'build',
    buildStart() { found = false; },
    transform(code, id) {
      if (id !== HELPER) return null;
      found = true;
      return { code: waitForEveryStylesheet(code), map: null };
    },
    generateBundle() {
      if (!found) throw new Error('The part of Vite that loads stylesheets was not found (scripts/waitForStylesheets.js).');
    },
  };
}
