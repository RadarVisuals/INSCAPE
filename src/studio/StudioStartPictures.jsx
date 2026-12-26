// The drawings on the Start cards: outlines in the interface's own colour, all
// with the same line. What lies in front hides what is behind it.
function Drawing({ viewBox = '0 0 250 250', children }) {
  return <svg className="studio-start-drawing" viewBox={viewBox}>{children}</svg>;
}

function Tiles({ frames, ...props }) {
  return frames.map(([x, y, width, height]) => (
    <rect key={`${x} ${y}`} x={x} y={y} width={width} height={height} rx="4" {...props} />
  ));
}

// A grid of tiles that each have their own size; one says who you are.
const PAGE_TILES = [
  [18, 18, 100, 100], [130, 18, 102, 52], [130, 82, 30, 38], [172, 82, 60, 88],
  [18, 130, 68, 102], [98, 132, 62, 46], [98, 190, 62, 42], [172, 182, 60, 50],
];
export const PagePicture = () => (
  <Drawing>
    <Tiles frames={PAGE_TILES} />
    <path d="M34 118v-8c0-14 12-18 22-22 4-2 4-6 1-10-5-6-7-11-7-18 0-12 8-20 18-20s18 8 18 20c0 7-2 12-7 18-3 4-3 8 1 10 10 4 22 8 22 22v8" />
  </Drawing>
);

// One canvas with works and text over each other.
const SHEET = 'M45 45h160v160H45z';
const MIDDLE_WORK = 'M112 104h66v66h-66z';
const FRONT_WORK = 'M100 112l34 70H66z';
const Behind = ({ id, shapes }) => (
  <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="250" height="250">
    <path className="studio-start-shown" d="M0 0h250v250H0z" />
    {shapes.map(shape => <path key={shape} className="studio-start-hidden" d={shape} />)}
  </mask>
);
export const ScapePicture = () => (
  <Drawing>
    <Behind id="studio-start-behind-sheet" shapes={[SHEET]} />
    <Behind id="studio-start-behind-works" shapes={[MIDDLE_WORK, FRONT_WORK]} />
    <Behind id="studio-start-behind-front" shapes={[FRONT_WORK]} />
    <g mask="url(#studio-start-behind-sheet)">
      <rect x="40" y="40" width="170" height="170" transform="rotate(-18 125 125)" />
    </g>
    <path d={SHEET} />
    <g mask="url(#studio-start-behind-works)"><path d="M64 66h62v62H64z" /></g>
    <g mask="url(#studio-start-behind-front)"><path d={MIDDLE_WORK} /></g>
    <path d={FRONT_WORK} />
    <path d="M146 66h40M146 77h40M146 88h26" />
  </Drawing>
);

// A written page and a pen.
export const ArticlePicture = () => (
  <Drawing>
    <path d="M34 28h96l28 28v162a4 4 0 0 1-4 4H34a4 4 0 0 1-4-4V32a4 4 0 0 1 4-4zM130 28v24a4 4 0 0 0 4 4h24" />
    <path d="M52 66h36M52 96h84M52 114h84M52 132h84M52 150h56" />
    <path d="M187 110V62c0-20 6-34 12-34s12 14 12 34v48zM211 54c7 0 10 5 10 13v34" />
    <path d="M189 110l3 78h14l3-78M192 188l-3 12 10 24 10-24-3-12M199 224v-14" />
  </Drawing>
);

// Two inventories. The chosen works are in both: they stay on the profile.
const places = left => Array.from({ length: 12 }, (_, index) => [left + (index % 3) * 32, 38 + Math.floor(index / 3) * 32, 26, 26]);
const PROFILE_PLACES = places(8);
const LIBRARY_PLACES = places(152);
const CHOSEN = [1, 5, 6];
export const LibraryPicture = () => (
  <Drawing viewBox="-18 0 286 176">
    <text x="53" y="18">Universal Profile</text>
    <text x="197" y="18">Library</text>
    <rect x="2" y="32" width="102" height="134" rx="6" />
    <Tiles frames={PROFILE_PLACES.filter((_, index) => !CHOSEN.includes(index))} />
    <Tiles frames={CHOSEN.map(index => PROFILE_PLACES[index])} data-chosen />
    <path d="M111 92h14V80l14 19-14 19v-12h-14z" />
    <rect x="146" y="32" width="102" height="134" rx="6" />
    <Tiles frames={LIBRARY_PLACES.slice(0, CHOSEN.length)} data-chosen />
    <Tiles frames={LIBRARY_PLACES.slice(CHOSEN.length)} data-free />
  </Drawing>
);
