// Each chapter of a Profile page has its own address: the page's link with
// the chapter's name after a #. Shared as a link or a QR code, it opens that
// chapter; the landing is the page's link alone.

// A chapter's name as it reads in a link: lower case, words joined by dashes.
export function chapterSlug(chapter, number) {
  if (number === 0) return '';
  const slug = (chapter.name || '').normalize('NFKD').replace(/[̀-ͯ]/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/gu, '-').replace(/^-+|-+$/gu, '');
  return slug || `chapter-${number + 1}`;
}

// The chapter an address names; the landing when it names none of them.
export function chapterOfSlug(chapters, slug) {
  const wanted = decodeURIComponent(slug || '').toLowerCase();
  if (!wanted) return 0;
  const found = chapters.findIndex((chapter, number) => number > 0 && chapterSlug(chapter, number) === wanted);
  return Math.max(0, found);
}

export const chapterFromAddress = chapters => chapterOfSlug(chapters, globalThis.location?.hash.slice(1));

// Show the chapter in the address bar without a new step in the history.
export function showChapterAddress(chapters, number) {
  const { location, history } = globalThis;
  if (!location || !history) return;
  const slug = chapterSlug(chapters[number], number), hash = slug ? `#${slug}` : '';
  if (location.hash === hash) return;
  history.replaceState(history.state, '', `${location.pathname}${location.search}${hash}`);
}
