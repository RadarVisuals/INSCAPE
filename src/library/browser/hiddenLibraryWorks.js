// Works the owner hid from their Library stay hidden on this device until
// they show them again. Nothing changes on chain or on the profile.
const key = profile => `inscape:library-hidden:${profile}`;

export function readHiddenWorks(storage, profile) {
  if (!profile) return new Set();
  try {
    const saved = JSON.parse(storage?.getItem(key(profile)) || '[]');
    return new Set(Array.isArray(saved) ? saved.filter(id => typeof id === 'string') : []);
  } catch { return new Set(); }
}

// Every list of works on screen follows the same choice.
export function createHiddenWorks(storage) {
  const known = new Map(), listeners = new Set();
  const get = profile => {
    if (!known.has(profile)) known.set(profile, readHiddenWorks(storage, profile));
    return known.get(profile);
  };
  return {
    get,
    subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); },
    set(profile, ids, hide) {
      if (!profile) return;
      const next = new Set(get(profile));
      ids.forEach(id => hide ? next.add(id) : next.delete(id));
      known.set(profile, next);
      try { storage?.setItem(key(profile), JSON.stringify([...next])); } catch { /* Memory still works for this visit. */ }
      listeners.forEach(listener => listener());
    },
  };
}

export const hiddenWorks = createHiddenWorks(globalThis.localStorage);
