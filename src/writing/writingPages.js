// How large a page is, for the room there is. Pages lie loose, with a gap
// between them, so `step` is how far apart two pages begin.
const PAGE_SHAPE = 1.32;
const PAGE_MIN_WIDTH = 300;
const PAGE_MAX_WIDTH = 640;
export const PAGE_GAP = 64;

export function pageSize({ width, height }) {
  const tall = Math.max(420, Math.floor(height));
  const pageWidth = Math.max(PAGE_MIN_WIDTH, Math.min(PAGE_MAX_WIDTH, Math.round(tall / PAGE_SHAPE), Math.floor(width)));
  // On a phone a page takes all the height there is.
  const pageHeight = pageWidth < 420 ? tall : Math.min(tall, Math.round(pageWidth * PAGE_SHAPE * 1.12));
  return { width: pageWidth, height: pageHeight,
    padding: pageWidth < 360 ? 28 : pageWidth < 520 ? 44 : 60, step: pageWidth + PAGE_GAP };
}

export const pageAt = (left, step) => Math.max(0, Math.floor((left + 4) / step));
export const pageCount = (contentWidth, size) => Math.max(1, Math.round((contentWidth + 2 * size.padding + PAGE_GAP) / size.step));

// Which blocks stand on each page. A block that began on an earlier page comes
// along whole, so its lines break at the same words: `skip` says how many pages
// back it began, `top` how far down.
export function blocksByPage(blocks, count) {
  return Array.from({ length: count }, (_, page) => {
    const here = blocks.filter(block => block.first <= page && block.last >= page);
    return { blocks: here.map(block => block.index), skip: here.length ? page - here[0].first : 0, top: here[0]?.top || 0,
      heading: blocks.find(block => block.heading && block.first === page)?.heading || '' };
  });
}
