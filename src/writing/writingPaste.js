import { safeArticleLink } from '../studio/text/domain/article.js';

// What comes along from another program: its structure, and bold, italic and
// links. Fonts, colours and every other attribute stay behind.
const KEPT = new Set(['P', 'DIV', 'BR', 'H1', 'H2', 'H3', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'HR', 'STRONG', 'EM', 'A']);
const DROPPED = new Set(['STYLE', 'SCRIPT', 'TITLE', 'TEMPLATE', 'HEAD', 'META', 'LINK']);

const replaceTag = (element, tag) => {
  const next = element.ownerDocument.createElement(tag);
  next.append(...element.childNodes);
  element.replaceWith(next);
  return next;
};

// Word processors write bold as a style, and Google Docs wraps everything in a
// <b> that is not bold at all.
function plainFormatting(element) {
  const weight = element.style?.fontWeight;
  const heading = element.closest('h1, h2, h3, h4, h5, h6');
  const bold = weight ? weight === 'bold' || Number(weight) >= 600 : ['B', 'STRONG'].includes(element.tagName);
  const italic = element.style?.fontStyle ? element.style.fontStyle === 'italic' : ['I', 'EM'].includes(element.tagName);
  if (!['B', 'STRONG', 'I', 'EM', 'SPAN'].includes(element.tagName)) return element;
  const wrap = tag => {
    const mark = element.ownerDocument.createElement(tag);
    mark.append(...element.childNodes);
    element.append(mark);
  };
  if (bold && !heading) wrap('strong');
  if (italic) wrap('em');
  return replaceTag(element, 'span');
}

export function cleanPastedHtml(html) {
  const page = new DOMParser().parseFromString(html, 'text/html');
  for (const found of [...page.body.querySelectorAll('*')]) {
    if (!found.isConnected) continue;
    if (DROPPED.has(found.tagName)) { found.remove(); continue; }
    const element = plainFormatting(/^H[4-6]$/u.test(found.tagName) ? replaceTag(found, 'h3') : found);
    const href = element.getAttribute('href');
    const slice = element.getAttribute('data-pm-slice');
    const artwork = element.tagName === 'FIGURE' ? element.getAttribute('data-artwork') : null;
    const pageBreak = element.tagName === 'HR' && element.hasAttribute('data-page-break');
    for (const { name } of [...element.attributes]) element.removeAttribute(name);
    if (slice !== null) element.setAttribute('data-pm-slice', slice);
    if (pageBreak) element.setAttribute('data-page-break', '');
    if (artwork !== null) {
      element.setAttribute('data-artwork', artwork);
      element.replaceChildren();
    } else if (element.tagName === 'A' && safeArticleLink(href)) element.setAttribute('href', href);
    else if (!KEPT.has(element.tagName) || element.tagName === 'A') {
      if (slice === null) element.replaceWith(...element.childNodes);
    }
  }
  return page.body.innerHTML;
}
