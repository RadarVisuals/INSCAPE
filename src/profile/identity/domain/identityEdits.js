import { BRAND_LIMITS, cleanBrand, emptyBrand } from './profileBrand.js';

// The maker's own details, each change giving a new identity presentation.
// They belong to the profile: every scape of the maker shares them.
const oneLine = value => String(value ?? '').replace(/\s+/gu, ' ').trim();

export const WORD_LIMITS = Object.freeze({ about: 480, tags: 16, tag: 48 });

// `change` holds only the details that differ (name, role, marks, colours).
export const withBrand = (presentation, change) => ({
  ...presentation,
  brand: cleanBrand({ ...(presentation.brand || emptyBrand()), ...change }),
});

// Left empty, the Universal Profile's own text is shown; that profile itself
// is unchanged.
export function withAbout(presentation, about) {
  const customText = oneLine(about);
  if (customText.length > WORD_LIMITS.about) throw new Error(`Keep the text to ${WORD_LIMITS.about} characters.`);
  return { ...presentation, bio: customText ? { mode: 'inscape', customText } : { mode: 'official', customText: '' } };
}

export const tagList = typed => [...new Set(typed.split(',').map(oneLine).filter(Boolean))];

export function withTags(presentation, tags) {
  const additional = [...new Set(tags.map(oneLine).filter(Boolean))];
  if (additional.length > WORD_LIMITS.tags) throw new Error(`Keep it to ${WORD_LIMITS.tags} tags.`);
  if (additional.some(tag => tag.length > WORD_LIMITS.tag)) throw new Error(`Keep each tag to ${WORD_LIMITS.tag} characters.`);
  return { ...presentation, tags: { includeOfficial: !additional.length, additional } };
}

// The picture visitors see in Inscape: a Library image, or null for the
// Universal Profile's own.
export function withAvatar(presentation, choice) {
  const { shape } = presentation.avatar;
  const avatar = choice
    ? { mode: 'inscape', stableAssetId: choice.stableAssetId, shape, selectedMedia: choice.media }
    : { mode: 'official', stableAssetId: null, shape };
  return { ...presentation, avatar };
}

// The texts of the card, each typed on the card itself. `typed` reads the
// maker's own words, empty while the Universal Profile's are shown.
export const CARD_TEXTS = Object.freeze({
  name: {
    label: 'a name', max: BRAND_LIMITS.name,
    typed: ({ brand }) => brand?.displayName || '',
    save: (presentation, displayName) => withBrand(presentation, { displayName }),
  },
  role: {
    label: 'a role', max: BRAND_LIMITS.role,
    typed: ({ brand }) => brand?.role || '',
    save: (presentation, role) => withBrand(presentation, { role }),
  },
  title: {
    label: 'one line', max: BRAND_LIMITS.title,
    typed: ({ brand }) => brand?.title || '',
    save: (presentation, title) => withBrand(presentation, { title }),
  },
  about: {
    label: 'a few sentences', max: WORD_LIMITS.about,
    typed: ({ bio }) => (bio.mode === 'inscape' ? bio.customText : ''),
    save: withAbout,
  },
  tags: {
    label: 'tags, with a comma between them', max: WORD_LIMITS.tags * (WORD_LIMITS.tag + 2),
    typed: ({ tags }) => tags.additional.join(', '),
    save: (presentation, typed) => withTags(presentation, tagList(typed)),
  },
});
