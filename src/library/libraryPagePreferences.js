import { createLocalPreferencesStore } from '../studio/editor/localPreferencesStore.js';
import { defaultBrowserPreferences, validBrowserPreferences } from './browser/browserPreferences.js';

const OWN_ORDER = 'curated';
// Only the Library itself can be sorted by hand.
const valid = value => validBrowserPreferences({ ...value, sort: value.sort === OWN_ORDER ? defaultBrowserPreferences().sort : value.sort });

// How the maker looks at each side of the Library page: the start folder, the
// order and the size of the works. A search is over once they leave.
export function createLibraryPagePreferences({ role, profile, storage }) {
  const defaults = { ...defaultBrowserPreferences(), hideLabels: true, assetSize: 88,
    ...(role === 'destination' && { sort: OWN_ORDER }) };
  return createLocalPreferencesStore({ key: `inscape:library-page:${role}:${profile.toLowerCase()}`, storage, delay: 0, label: 'Library',
    initial: defaults,
    decode(saved) {
      const value = JSON.parse(saved);
      if (!valid(value)) throw Error('Invalid preferences');
      return { ...value, query: '', collection: 'all' };
    } });
}
