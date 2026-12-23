// How large a page is and how many lie open, for the room there is.
const PAGE_SHAPE = 1.32;
const PAGE_MIN_WIDTH = 300;
const PAGE_MAX_WIDTH = 560;
const SPREAD_MIN_WIDTH = 380;

export function pageSize({ width, height }) {
  const tall = Math.max(420, Math.floor(height));
  const wide = Math.min(PAGE_MAX_WIDTH, Math.round(tall / PAGE_SHAPE));
  const perSpread = width >= 2 * SPREAD_MIN_WIDTH ? 2 : 1;
  const pageWidth = Math.max(PAGE_MIN_WIDTH, Math.min(wide, Math.floor(width / perSpread)));
  return { width: pageWidth, height: Math.min(tall, Math.round(pageWidth * PAGE_SHAPE * 1.12)), perSpread,
    padding: pageWidth < 360 ? 28 : 44 };
}

export const spreadStart = (page, perSpread) => Math.floor(page / perSpread) * perSpread;
export const pageAt = (left, pageWidth) => Math.max(0, Math.floor((left + 4) / pageWidth));
export const pageCount = (contentWidth, size) => Math.max(1, Math.round((contentWidth + 2 * size.padding) / size.width));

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
