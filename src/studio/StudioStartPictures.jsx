// The drawings on the Start cards: outlines in the interface's own colour, with
// one part in the accent. Pointing at a card fills in the rest and shows what
// you do there; studioStart.css holds the colours and the movement. What lies in
// front hides what is behind it. Each fills a square of 216, and straight lines
// sit on multiples of 4: at the sizes in studioStart.css they then fall on whole
// pixels, so every line looks equally thick.
function Drawing({ children }) {
  return <svg className="studio-start-drawing" viewBox="0 0 216 216">{children}</svg>;
}

// `data-lit` shows its colour at rest too.
const Tile = ({ frame: [x, y, width, height], ...rest }) => (
  <rect x={x} y={y} width={width} height={height} rx="4" {...rest} />
);

// A grid of tiles that each have their own size, now and when you point at it;
// one says who you are.
const PAGE_TILES = [
  { frame: [0, 0, 100, 100], tone: 'accent', lit: true },
  { frame: [112, 0, 104, 52], tone: 'blue' },
  { frame: [112, 64, 32, 36], tone: 'gold' },
  { frame: [156, 64, 60, 88], to: [156, 64, 60, 60], tone: 'rose' },
  { frame: [0, 112, 68, 104], to: [0, 112, 88, 104], tone: 'gold' },
  { frame: [80, 112, 64, 48], to: [100, 112, 44, 68], tone: 'green' },
  { frame: [80, 172, 64, 44], to: [100, 192, 44, 24], tone: 'accent' },
  { frame: [156, 164, 60, 52], to: [156, 136, 60, 80], tone: 'blue' },
];
const sides = (frame, suffix = '') => Object.fromEntries(['x', 'y', 'width', 'height']
  .map((side, place) => [`--${side}${suffix}`, `${frame[place]}px`]));
export const PagePicture = () => (
  <Drawing>
    {PAGE_TILES.map(({ frame, to = frame, tone, lit }) => (
      <Tile key={frame.join(' ')} frame={frame} data-tone={tone} data-lit={lit} className="studio-start-resizes"
        style={{ ...sides(frame), ...sides(to, '-to') }} />
    ))}
    <path d="M16 100v-8c0-14 12-18 22-22 4-2 4-6 1-10-5-6-7-11-7-18 0-12 8-20 18-20s18 8 18 20c0 7-2 12-7 18-3 4-3 8 1 10 10 4 22 8 22 22v8" />
  </Drawing>
);

// One canvas with works and text over each other.
const SHEET = { d: 'M28 28h160v160H28z' };
const BACK_WORK = { d: 'M48 48h60v60H48z', className: 'studio-start-back-work' };
const MIDDLE_WORK = { d: 'M92 88h68v64H92z', className: 'studio-start-middle-work' };
const FRONT_WORK = { d: 'M84 96l36 68H48z', className: 'studio-start-front-work' };
const Behind = ({ id, shapes }) => (
  <mask id={id} maskUnits="userSpaceOnUse" x="-20" y="-20" width="256" height="256">
    <path className="studio-start-shown" d="M-20-20h256v256H-20z" />
    {shapes.map(({ d, className = '' }) => <path key={d} className={`studio-start-hidden ${className}`} d={d} />)}
  </mask>
);
export const ScapePicture = () => (
  <Drawing>
    <Behind id="studio-start-behind-sheet" shapes={[SHEET]} />
    <Behind id="studio-start-behind-works" shapes={[MIDDLE_WORK, FRONT_WORK]} />
    <Behind id="studio-start-behind-front" shapes={[FRONT_WORK]} />
    <g mask="url(#studio-start-behind-sheet)">
      <rect className="studio-start-back-sheet" x="23" y="23" width="170" height="170" data-tone="gold" />
    </g>
    <path {...SHEET} />
    <path d="M132 52h36M132 64h36M132 76h24" />
    <g mask="url(#studio-start-behind-works)"><path {...BACK_WORK} data-tone="blue" /></g>
    <g mask="url(#studio-start-behind-front)"><path {...MIDDLE_WORK} data-tone="rose" /></g>
    <path {...FRONT_WORK} data-tone="accent" data-lit />
  </Drawing>
);

// A written page and a pen, which writes the last line.
export const ArticlePicture = () => (
  <Drawing>
    <path d="M4 0h104l32 32v180a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4V4a4 4 0 0 1 4-4z" />
    <path d="M108 0v28a4 4 0 0 0 4 4h28z" data-tone="gold" />
    <path d="M24 44h40M24 76h92M24 96h92M24 116h92" />
    <path className="studio-start-written" d="M24 136h60" />
    <g className="studio-start-pen">
      <path d="M208 28c6 0 8 4 8 10v42" />
      <path d="M176 88V36c0-22 8-36 16-36s16 14 16 36v52z" data-tone="accent" data-lit />
      <path d="M180 88l4 88h16l4-88z" data-tone="blue" />
      <path d="M184 176l-4 16 12 24 12-24-4-16z" data-tone="gold" />
      <path d="M192 216v-20" />
    </g>
  </Drawing>
);

// Two inventories, with a work dragged from one to the other. The full tiles are
// that same work: it stays on the profile and is in the Library too.
const inventory = left => [[12, 12], [56, 12], [12, 56], [56, 56]].map(([x, y]) =>
  [left + x, 116 + y, 32, 32]);
const TONES = ['accent', 'blue', 'rose', 'gold'];
const POINTER = 'M124 32v32l9-8 6 14 7-3-6-13h12z';
export const LibraryPicture = () => (
  <Drawing>
    <mask id="studio-start-behind-pointer" maskUnits="userSpaceOnUse" x="-4" y="-4" width="224" height="224">
      <path className="studio-start-shown" d="M-4-4h224v224H-4z" />
      <path className="studio-start-hidden" data-wide d={POINTER} />
    </mask>
    <path d="M28 104V68a44 44 0 0 1 44-44M144 24a44 44 0 0 1 44 44v36M176 92l12 12 12-12" />
    <rect y="116" width="100" height="100" rx="6" />
    {inventory(0).map((frame, place) => <Tile key={place} frame={frame} data-tone={TONES[place]} data-lit={!place || undefined} />)}
    <rect x="116" y="116" width="100" height="100" rx="6" />
    {inventory(116).map((frame, place) => <Tile key={place} frame={frame} {...(place === 1 && { 'data-tone': 'accent', 'data-lit': true, className: 'studio-start-arrives' })} />)}
    <g className="studio-start-dragged">
      <g mask="url(#studio-start-behind-pointer)"><Tile frame={[84, 0, 48, 48]} data-tone="accent" data-lit /></g>
      <path d={POINTER} data-tone="ink" data-lit />
    </g>
  </Drawing>
);
