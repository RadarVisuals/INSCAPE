// The drawings on the Start cards: outlines in the interface's own colour. What
// lies in front hides what is behind it. Each fills a square of 216, and straight
// lines sit on multiples of 4: at the three sizes in studioStart.css they then
// fall on whole pixels, so every line looks equally thick.
function Drawing({ children }) {
  return <svg className="studio-start-drawing" viewBox="0 0 216 216">{children}</svg>;
}

function Tiles({ frames, full }) {
  return frames.map(([x, y, width, height]) => (
    <rect key={`${x} ${y}`} x={x} y={y} width={width} height={height} rx="4" data-full={full} />
  ));
}

// A grid of tiles that each have their own size; one says who you are.
const PAGE_TILES = [
  [0, 0, 100, 100], [112, 0, 104, 52], [112, 64, 32, 36], [156, 64, 60, 88],
  [0, 112, 68, 104], [80, 112, 64, 48], [80, 172, 64, 44], [156, 164, 60, 52],
];
export const PagePicture = () => (
  <Drawing>
    <Tiles frames={PAGE_TILES} />
    <path d="M16 100v-8c0-14 12-18 22-22 4-2 4-6 1-10-5-6-7-11-7-18 0-12 8-20 18-20s18 8 18 20c0 7-2 12-7 18-3 4-3 8 1 10 10 4 22 8 22 22v8" />
  </Drawing>
);

// One canvas with works and text over each other.
const SHEET = 'M28 28h160v160H28z';
const MIDDLE_WORK = 'M92 88h68v64H92z';
const FRONT_WORK = 'M84 96l36 68H48z';
const Behind = ({ id, shapes }) => (
  <mask id={id} maskUnits="userSpaceOnUse" x="-4" y="-4" width="224" height="224">
    <path className="studio-start-shown" d="M-4-4h224v224H-4z" />
    {shapes.map(shape => <path key={shape} className="studio-start-hidden" d={shape} />)}
  </mask>
);
export const ScapePicture = () => (
  <Drawing>
    <Behind id="studio-start-behind-sheet" shapes={[SHEET]} />
    <Behind id="studio-start-behind-works" shapes={[MIDDLE_WORK, FRONT_WORK]} />
    <Behind id="studio-start-behind-front" shapes={[FRONT_WORK]} />
    <g mask="url(#studio-start-behind-sheet)">
      <rect x="23" y="23" width="170" height="170" transform="rotate(-18 108 108)" />
    </g>
    <path d={SHEET} />
    <g mask="url(#studio-start-behind-works)"><path d="M48 48h60v60H48z" /></g>
    <g mask="url(#studio-start-behind-front)"><path d={MIDDLE_WORK} /></g>
    <path d={FRONT_WORK} />
    <path d="M132 52h36M132 64h36M132 76h24" />
  </Drawing>
);

// A written page and a pen.
export const ArticlePicture = () => (
  <Drawing>
    <path d="M4 0h104l32 32v180a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4V4a4 4 0 0 1 4-4zM108 0v28a4 4 0 0 0 4 4h28" />
    <path d="M24 44h40M24 76h92M24 96h92M24 116h92M24 136h60" />
    <path d="M176 88V36c0-22 8-36 16-36s16 14 16 36v52zM208 28c6 0 8 4 8 10v42" />
    <path d="M180 88l4 88h16l4-88M184 176l-4 16 12 24 12-24-4-16M192 216v-20" />
  </Drawing>
);

// Two inventories, with a work dragged from one to the other. The full tiles are
// that same work: it stays on the profile and is in the Library too.
const inventory = left => [0, 1, 2, 3, 4, 5].map(place =>
  [left + 8 + (place % 2) * 44, 84 + Math.floor(place / 2) * 44, 36, 36]);
const POINTER = 'M120 28v26l7-6 5 11 6-3-5-10h9z';
export const LibraryPicture = () => (
  <Drawing>
    <mask id="studio-start-behind-pointer" maskUnits="userSpaceOnUse" x="-4" y="-4" width="224" height="224">
      <path className="studio-start-shown" d="M-4-4h224v224H-4z" />
      <path className="studio-start-hidden" data-wide d={POINTER} />
    </mask>
    <path d="M48 60C48 36 60 22 82 22M134 22C156 22 168 36 168 60M158 52l10 10 10-10" />
    <g mask="url(#studio-start-behind-pointer)"><Tiles frames={[[90, 4, 36, 36]]} full /></g>
    <path d={POINTER} />
    <rect y="76" width="96" height="140" rx="6" />
    <Tiles frames={inventory(0).filter((_, place) => place !== 1)} />
    <Tiles frames={[inventory(0)[1]]} full />
    <rect x="120" y="76" width="96" height="140" rx="6" />
    <Tiles frames={inventory(120).slice(1)} />
    <Tiles frames={[inventory(120)[0]]} full />
  </Drawing>
);
