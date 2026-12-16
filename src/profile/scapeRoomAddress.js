// Each chapter of a Profile page has its own address: the page's link with
// the chapter's name after a #. Shared as a link or a QR code, it opens that
// chapter; the landing is the page's link alone.

// A chapter's name as it reads in a link: lower case, words joined by dashes.
function nameSlug(chapter, number) {
  const slug = (chapter.name || '').normalize('NFKD').replace(/[̀-ͯ]/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/gu, '-').replace(/^-+|-+$/gu, '');
  return slug || `chapter-${number + 1}`;
}

// A chapter's own address. A name an earlier chapter already uses gets the
// first number no chapter before it holds: "Work", "Work", "Work 2" read
// work, work-2, work-2-2, never the same address twice.
export function chapterSlug(chapters, number) {
  if (number === 0) return '';
  const taken = new Set();
  let slug = '';
  for (let n = 1; n <= number; n += 1) {
    const name = nameSlug(chapters[n], n);
    slug = name;
    for (let count = 2; taken.has(slug); count += 1) slug = `${name}-${count}`;
    taken.add(slug);
  }
  return slug;
}

// The chapter an address names; the landing when it names none of them, or
// cannot be read (a link cut off mid-character must still open the page).
export function chapterOfSlug(chapters, slug) {
  let wanted = '';
  try { wanted = decodeURIComponent(slug || '').toLowerCase(); } catch { return 0; }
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
