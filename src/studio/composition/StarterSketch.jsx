import { starterLayout } from './compositionStarters.js';
import './starterSketch.css';

// What belongs in each cell, drawn on a 24 × 24 field.
const MARKS = {
  card: 'M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4 21c0-9 16-9 16 0',
  image: 'M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4',
  text: 'M4 6h16M4 12h16M4 18h10',
  link: 'M7 17 17 7M9 7h8v8',
  scape: 'M3 5h18v14H3zM10 5v14M10 12h11',
  strips: 'M4 4v16M9 4v16M14 4v16M19 4v16',
  details: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 11v6M12 7v1',
};
const LARGEST_MARK = 200;

// Says which templates do something for a visitor. The others stand still.
export const StarterMark = ({ starter }) => starter.live ? <em className="starter-mark">{starter.live}</em> : null;

// A small picture of a template: its cells, each with a mark for what goes in.
export default function StarterSketch({ starter }) {
  const { rectangles } = starterLayout(starter);
  return <svg className="starter-sketch" aria-hidden="true" viewBox={`0 0 ${starter.width} ${starter.height}`}>
    {rectangles.map((frame, index) => {
      const role = starter.cells[index][4];
      const size = Math.min(LARGEST_MARK, frame.width * .6, frame.height * .7);
      const left = frame.left + (frame.width - size) / 2, top = frame.top + (frame.height - size) / 2;
      return <g key={index}>
        <rect data-role={role} x={frame.left + 5} y={frame.top + 5} width={frame.width - 10} height={frame.height - 10} />
        {MARKS[role] && <path d={MARKS[role]} transform={`translate(${left} ${top}) scale(${size / 24})`} />}
      </g>;
    })}
  </svg>;
}
