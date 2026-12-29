const SIGNED_IN_KEY = 'inscape:has-signed-in';

// Who never signed in on this device first reads what Inscape is. Inside a LUKSO
// host, or without storage to remember it by, the sign-in comes at once.
export function isNewcomer(storage = () => window.localStorage) {
  if (window.parent !== window) return false;
  try { return storage().getItem(SIGNED_IN_KEY) === null; } catch { return false; }
}

export function rememberSignIn(storage = () => window.localStorage) {
  try { storage().setItem(SIGNED_IN_KEY, 'true'); } catch { /* The introduction shows again. */ }
}
