import { useState } from 'react';
import RackMenu from '../../app/menus/RackMenu.jsx';
import { useSpaceView } from './SpaceViewContext.js';
import { useSpaceCamera } from './SpaceCamera.jsx';
import { unprojectSpacePosition } from './spaceGeometry.js';

// Preserve the invocation point, rather than the submenu click or the menu's
// viewport-clamped position. Space owns conversion from screen to world.
export default function SpaceCommandMenu({ anchor, onCommand, ...props }) {
  const view = useSpaceView(), { offset } = useSpaceCamera();
  const [position] = useState(() => unprojectSpacePosition({ left: anchor.x, top: anchor.y }, view.scale, offset));
  return <RackMenu {...props} anchor={anchor} onCommand={id => onCommand(id, {
    position, canvas: view.getPresentation(),
  })} />;
}
