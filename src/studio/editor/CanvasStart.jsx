import { useLayoutEffect, useRef } from 'react';
import { artworkRecords } from '../saving/domain/artworkLayers.js';
import { startTextFrame } from '../image/canvasPlacement.js';
import { useFreeCanvas } from '../image/useClickedWork.js';
import { useCanvasArea } from './CanvasAreaContext.jsx';
import { useSpaceCamera } from './SpaceCamera.jsx';
import { useSpaceView } from './SpaceViewContext.js';
import './canvasStart.css';

const DRAWING = tool => !['select', 'hand'].includes(tool);

// An empty canvas says how to begin, in its middle, like an empty tile does.
export default function CanvasStart({ hidden, onAddWork, onAddText }) {
  const view = useSpaceView();
  const free = useFreeCanvas();
  const empty = free && !artworkRecords(view.content).length;
  if (hidden || !empty || DRAWING(view.interactionTool)) return null;
  return <StartButtons onAddWork={onAddWork}
    onAddText={area => onAddText({ frame: startTextFrame(area), canvas: view.getPresentation() })} />;
}

function StartButtons({ onAddWork, onAddText }) {
  const { area } = useCanvasArea();
  const { getCamera, subscribeCameraPaint } = useSpaceCamera();
  const node = useRef(null);
  useLayoutEffect(() => {
    const place = ({ scale, offset }) => {
      node.current.style.left = `${offset.x + (area.left + area.width / 2) * scale}px`;
      node.current.style.top = `${offset.y + (area.top + area.height / 2) * scale}px`;
    };
    place(getCamera());
    return subscribeCameraPaint(place);
  });
  return <div ref={node} className="canvas-start" data-studio-overlay onPointerDown={event => event.stopPropagation()}>
    <button type="button" onClick={event => onAddWork(event.currentTarget)}>+ Add a work</button>
    <button type="button" onClick={() => onAddText(area)}>+ Add text</button>
  </div>;
}
