import { memo, useEffect, useState } from 'react';
import { roomWalls } from './scapeRoomGeometry.js';

// How far the back wall follows the pointer, in screen pixels across and down.
const SHIFT_X = 16, SHIFT_Y = 11;

function Walls({ frame, back }) {
  const corners = [[frame.left, frame.top, back.left, back.top], [frame.left + frame.width, frame.top, back.left + back.width, back.top],
    [frame.left + frame.width, frame.top + frame.height, back.left + back.width, back.top + back.height],
    [frame.left, frame.top + frame.height, back.left, back.top + back.height]];
  const walls = roomWalls(frame, back);
  return <svg className="scape-room-walls" aria-hidden="true" viewBox={`0 0 ${frame.width} ${frame.height}`} preserveAspectRatio="none">
    <defs>{walls.map(wall => <linearGradient key={wall.id} id={`scape-room-${wall.id}`} gradientUnits="userSpaceOnUse"
      x1={wall.from[0]} y1={wall.from[1]} x2={wall.to[0]} y2={wall.to[1]}>
      <stop offset="0" stopColor="#1c1c22" /><stop offset="1" stopColor="#020203" /></linearGradient>)}</defs>
    <rect width={frame.width} height={frame.height} fill="#020203" />
    {walls.map(wall => <polygon key={wall.id} points={wall.points.map(point => point.join(',')).join(' ')} fill={`url(#scape-room-${wall.id})`} />)}
    <g className="scape-room-lines">
      {corners.map(([x1, y1, x2, y2], index) => <line key={index} {...{ x1, y1, x2, y2 }} />)}
      <rect x={back.left} y={back.top} width={back.width} height={back.height} fill="none" />
    </g>
  </svg>;
}

// The room's walls. With parallax the back wall follows the pointer a little,
// and the page's cells (through two CSS variables on the room) the other way.
// Only the walls redraw on a pointer move, never the page.
function ScapeRoomWalls({ frame, back, room, parallax, glow }) {
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  useEffect(() => {
    const node = room.current;
    if (!parallax || !node) return undefined;
    let frameRequest = 0, latest = null;
    const apply = () => {
      frameRequest = 0;
      const box = node.getBoundingClientRect();
      const x = Math.max(-1, Math.min(1, (latest.clientX - box.left) / box.width * 2 - 1));
      const y = Math.max(-1, Math.min(1, (latest.clientY - box.top) / box.height * 2 - 1));
      node.style.setProperty('--room-parallax-x', x.toFixed(3));
      node.style.setProperty('--room-parallax-y', y.toFixed(3));
      setPointer({ x, y });
    };
    const move = event => { latest = event; if (!frameRequest) frameRequest = requestAnimationFrame(apply); };
    node.addEventListener('pointermove', move);
    return () => {
      cancelAnimationFrame(frameRequest); node.removeEventListener('pointermove', move);
      node.style.removeProperty('--room-parallax-x'); node.style.removeProperty('--room-parallax-y');
    };
  }, [parallax, room]);
  const shifted = parallax ? { ...back, left: back.left + pointer.x * SHIFT_X, top: back.top + pointer.y * SHIFT_Y } : back;
  return <>
    <Walls frame={frame} back={shifted} />
    {glow && <div className="scape-room-glow" aria-hidden="true" style={{ backgroundColor: glow,
      '--glow-x': `${shifted.left + shifted.width / 2}px`, '--glow-y': `${shifted.top + shifted.height / 2}px` }} />}
  </>;
}

export default memo(ScapeRoomWalls);
