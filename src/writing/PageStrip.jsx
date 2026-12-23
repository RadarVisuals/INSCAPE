import { useEffect, useRef, useState } from 'react';
import { blocksByPage, pageAt, PAGE_GAP } from './writingPages.js';

const STRIP_WIDTH = 104;
// Small pages follow once the writer pauses, so typing stays quick.
const PAUSE = 220;

export function flowStyle(size) {
  const width = size.width - 2 * size.padding;
  return { left: size.padding, top: size.padding, width, height: size.height - 2 * size.padding,
    columnWidth: width, columnGap: 2 * size.padding + PAGE_GAP,
    '--page-text-height': size.height - 2 * size.padding + 'px', '--page-padding': size.padding + 'px' };
}

// A copy that shows the same words; a text field only holds them as its value.
function copyOf(element) {
  if (element.tagName !== 'TEXTAREA') return element.cloneNode(true);
  const copy = document.createElement('div');
  copy.className = element.className;
  copy.textContent = element.value;
  return copy;
}

function readBlocks(flow, size) {
  const origin = flow.getBoundingClientRect();
  const body = flow.querySelector('.writing-body');
  const elements = [...flow.children].filter(element => !element.contains(body)).concat([...(body?.children || [])]);
  return elements.map((element, index) => {
    const parts = element.getClientRects();
    const first = parts[0] || element.getBoundingClientRect();
    return { index, element, inBody: element.parentNode === body, top: Math.max(0, first.top - origin.top),
      first: pageAt(first.left - origin.left, size.step),
      last: pageAt((parts[parts.length - 1] || first).left - origin.left, size.step),
      heading: /^H[12]$/u.test(element.tagName) ? element.textContent : '' };
  });
}

function smallPage(blocks, { skip, top }, size) {
  const flow = document.createElement('div');
  flow.className = 'writing-flow';
  for (const [key, value] of Object.entries(flowStyle(size))) {
    if (key.startsWith('--')) flow.style.setProperty(key, value);
    else flow.style[key] = value + 'px';
  }
  flow.style.marginLeft = -skip * size.step + 'px';
  const spacer = document.createElement('div');
  spacer.style.height = top + 'px';
  const host = document.createElement('div'), body = document.createElement('div');
  host.className = 'writing-body-host';
  body.className = 'writing-body';
  host.append(body);
  flow.append(spacer);
  blocks.forEach((block, index) => {
    const copy = copyOf(block.element);
    copy.classList.remove('ProseMirror-selectednode');
    if (index === 0) Object.assign(copy.style, { marginTop: 0, breakBefore: 'auto' });
    (block.inBody ? body : flow).append(copy);
  });
  if (blocks[0]?.inBody) host.style.marginTop = 0;
  flow.append(host);
  return flow;
}

function SmallPage({ content, size }) {
  const holder = useRef(null);
  useEffect(() => { holder.current.replaceChildren(content); }, [content]);
  const scale = STRIP_WIDTH / size.width;
  return <span className="writing-strip-page" inert="" style={{ height: Math.round(size.height * scale) }}>
    <div ref={holder} style={{ transform: `scale(${scale})` }} />
  </span>;
}

// Every page of the article, small, with the chapters that start on it.
export default function PageStrip({ flow, size, count, revision, current, onPage }) {
  const [pages, setPages] = useState([]);
  const list = useRef(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!flow.current) return;
      const blocks = readBlocks(flow.current, size);
      setPages(blocksByPage(blocks, count).map(page => ({ heading: page.heading, size,
        content: smallPage(page.blocks.map(index => blocks[index]), page, size) })));
    }, PAUSE);
    return () => clearTimeout(timer);
  }, [flow, size, count, revision]);
  useEffect(() => { list.current.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' }); }, [current, pages.length]);

  return <nav aria-label="Pages" className="writing-strip-nav"><ol ref={list} className="writing-strip">
    {pages.map((page, index) => <li key={index}>
      <button type="button" onClick={() => onPage(index)} aria-label={`Page ${index + 1}${page.heading ? ', ' + page.heading : ''}`}
        aria-current={index === current ? 'page' : undefined}>
        <SmallPage content={page.content} size={page.size} />
        {index + 1} {page.heading}
      </button>
    </li>)}
  </ol></nav>;
}
