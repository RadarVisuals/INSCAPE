// Each chapter of a Profile page has its own address: the page's link with
// the chapter's name after a #. Shared as a link or a QR code, it opens that
// chapter; the landing is the page's link alone.

// A chapter's name as it reads in a link: lower case, words joined by dashes.
function nameSlug(chapter, number) {
  const slug = (chapter.name || '').normalize('NFKD').replace(/[̀-ͯ]/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/gu, '-').replace(/^-+|-+$/gu, '');
  return slug || `chapter-${number + 1}`;
}

// A chapter's own address. A name an earlier chapter already uses gets a number.
export function chapterSlug(chapters, number) {
  if (number === 0) return '';
  const slug = nameSlug(chapters[number], number);
  const before = chapters.slice(1, number).filter((chapter, index) => nameSlug(chapter, index + 1) === slug).length;
  return before ? `${slug}-${before + 1}` : slug;
}

// The chapter an address names; the landing when it names none of them.
export function chapterOfSlug(chapters, slug) {
  const wanted = decodeURIComponent(slug || '').toLowerCase();
  if (!wanted) return 0;
  const found = chapters.findIndex((_, number) => number > 0 && chapterSlug(chapters, number) === wanted);
  return Math.max(0, found);
}

export const chapterFromAddress = chapters => chapterOfSlug(chapters, globalThis.location?.hash.slice(1));

// Show the chapter in the address bar without a new step in the history.
export function showChapterAddress(chapters, number) {
  const { location, history } = globalThis;
  if (!location || !history) return;
  const slug = chapterSlug(chapters, number), hash = slug ? `#${slug}` : '';
  if (location.hash === hash) return;
  history.replaceState(history.state, '', `${location.pathname}${location.search}${hash}`);
}
