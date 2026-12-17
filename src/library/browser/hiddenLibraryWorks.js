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

export function saveHiddenWorks(storage, profile, ids) {
  if (!profile) return;
  try { storage?.setItem(key(profile), JSON.stringify([...ids])); } catch { /* Memory still works for this visit. */ }
}
