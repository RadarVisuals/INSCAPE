import { useLayoutEffect, useRef } from 'react';
import { paintSvgFirstPaint } from './svgFirstPaint.js';

export default function SvgFirstPaint({ snapshot, style }) {
  const canvas = useRef(null);
  useLayoutEffect(() => paintSvgFirstPaint(canvas.current, snapshot), [snapshot]);
  return <canvas ref={canvas} className="artwork-svg-first-paint" style={style} aria-hidden="true" />;
}
