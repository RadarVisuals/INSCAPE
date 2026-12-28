// The drawings on the Start cards: solid shapes in a few calm tones of the
// theme's own colours, lit from above. Pointing at a card shows what you do there;
// studioStart.css holds the tones, the shadows and the movement. Each fills a
// square of 216.
const TONES = ['accent', 'deep', 'soft', 'pale', 'quiet', 'paper', 'face'];

// Every tone runs from a lighter top to its own colour. One place for all four drawings.
export function DrawingTones() {
  return (
    <svg className="studio-start-tones" aria-hidden="true">
      {TONES.map(tone => (
        <linearGradient key={tone} id={`studio-start-${tone}`} x1="0" y1="0" x2="0" y2="1" data-tone={tone}>
          <stop /><stop offset="1" />
        </linearGradient>
      ))}
    </svg>
  );
}
const filled = tone => `url(#studio-start-${tone})`;

function Drawing({ children }) {
  return <svg className="studio-start-drawing" viewBox="0 0 216 216">{children}</svg>;
}

const Tile = ({ frame: [x, y, width, height], tone, ...rest }) => (
  <rect x={x} y={y} width={width} height={height} rx="8" fill={tone && filled(tone)} {...rest} />
);

// A grid of tiles that each have their own size, now and when you point at it;
// one says who you are.
const PAGE_TILES = [
  { frame: [0, 0, 100, 100], tone: 'accent' },
  { frame: [112, 0, 104, 52], tone: 'paper' },
  { frame: [112, 64, 32, 36], tone: 'pale' },
  { frame: [156, 64, 60, 88], to: [156, 64, 60, 60], tone: 'soft' },
  { frame: [0, 112, 68, 104], to: [0, 112, 88, 104], tone: 'quiet' },
  { frame: [80, 112, 64, 48], to: [100, 112, 44, 68], tone: 'deep' },
  { frame: [80, 172, 64, 44], to: [100, 192, 44, 24], tone: 'pale' },
  { frame: [156, 164, 60, 52], to: [156, 136, 60, 80], tone: 'accent' },
];
const sides = (frame, suffix = '') => Object.fromEntries(['x', 'y', 'width', 'height']
  .map((side, place) => [`--${side}${suffix}`, `${frame[place]}px`]));
export const PagePicture = () => (
  <Drawing>
    {PAGE_TILES.map(({ frame, to = frame, tone }) => (
      <Tile key={frame.join(' ')} frame={frame} tone={tone} className="studio-start-resizes studio-start-raised"
        style={{ ...sides(frame), ...sides(to, '-to') }} />
    ))}
    <path d="M14 100v-6c0-15 13-20 24-24 4-2 4-6 1-10-5-6-7-11-7-18 0-12 8-20 18-20s18 8 18 20c0 7-2 12-7 18-3 4-3 8 1 10 11 4 24 9 24 24v6z" fill={filled('face')} />
    <path className="studio-start-text-line" d="M126 18h48M126 32h72" />
    <circle cx="26" cy="138" r="11" fill={filled('pale')} />
    <path d="M179 83c0-2 2-3 4-2l16 10c2 1 2 4 0 5l-16 10c-2 1-4 0-4-2z" fill={filled('paper')} />
  </Drawing>
);

// One canvas with works and text over each other.
export const ScapePicture = () => (
  <Drawing>
    <rect className="studio-start-back-sheet studio-start-raised" x="23" y="23" width="170" height="170" rx="8" fill={filled('deep')} />
    <rect className="studio-start-raised" x="24" y="24" width="168" height="168" rx="8" fill={filled('paper')} />
    <path className="studio-start-text-line" d="M134 52h36M134 66h36M134 80h22" />
    <rect className="studio-start-back-work studio-start-raised" x="44" y="44" width="68" height="68" rx="6" fill={filled('quiet')} />
    <rect className="studio-start-middle-work studio-start-raised" x="92" y="88" width="76" height="70" rx="6" fill={filled('pale')} />
    <path className="studio-start-front-work studio-start-raised" d="M79 99c2-4 8-4 10 0l33 66c2 4-1 9-5 9H51c-4 0-7-5-5-9z" fill={filled('accent')} />
  </Drawing>
);

// A written page and a pen, which adds a line.
export const ArticlePicture = () => (
  <Drawing>
    <path className="studio-start-raised" d="M8 0h100l32 32v176a8 8 0 0 1-8 8H8a8 8 0 0 1-8-8V8a8 8 0 0 1 8-8z" fill={filled('paper')} />
    <path className="studio-start-raised" d="M108 0v24a8 8 0 0 0 8 8h24z" fill={filled('pale')} />
    <path className="studio-start-title-line" d="M24 44h48" />
    <path className="studio-start-text-line" d="M24 76h92M24 96h92M24 116h92M24 136h92" />
    <path className="studio-start-text-line studio-start-written" d="M24 156h60" />
    <g className="studio-start-pen"><g className="studio-start-raised">
      <path className="studio-start-clip" d="M208 28c5 0 7 4 7 10v42" />
      <path d="M180 86l4 92h16l4-92z" fill={filled('deep')} />
      <path d="M184 176l-5 16 13 24 13-24-5-16z" fill={filled('pale')} />
      <path className="studio-start-nib" d="M192 212v-18" />
      <path d="M176 90V36c0-22 8-36 16-36s16 14 16 36v54z" fill={filled('accent')} />
    </g></g>
  </Drawing>
);

// Two inventories, with a work dragged from one to the other. The full tiles are
// that same work: it stays on the profile and lands in the Library.
const inventory = left => [[12, 12], [56, 12], [12, 56], [56, 56]].map(([x, y]) =>
  [left + x, 116 + y, 32, 32]);
const ON_PROFILE = ['accent', 'quiet', 'soft', 'pale'];
export const LibraryPicture = () => (
  <Drawing>
    <path className="studio-start-arrow" d="M28 104V68a44 44 0 0 1 44-44M144 24a44 44 0 0 1 44 44v36M176 92l12 12 12-12" />
    <rect className="studio-start-tray studio-start-raised" y="116" width="100" height="100" rx="12" />
    {inventory(0).map((frame, place) => <Tile key={place} frame={frame} tone={ON_PROFILE[place]} />)}
    <rect className="studio-start-tray studio-start-raised" x="116" y="116" width="100" height="100" rx="12" />
    {inventory(116).map((frame, place) => <Tile key={place} frame={frame} className="studio-start-well" />)}
    <Tile frame={inventory(116)[1]} tone="accent" className="studio-start-arrives" />
    <g className="studio-start-dragged">
      <Tile frame={[84, 0, 48, 48]} tone="accent" className="studio-start-raised" />
      <path className="studio-start-pointer studio-start-raised" d="M124 40v24l7-6h10z" />
    </g>
  </Drawing>
);
