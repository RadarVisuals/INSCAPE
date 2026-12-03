import { SYSTEM_WORKFLOW_VISIBILITY } from './domain/studioDraft.js';
import { orderedLatticeProductionLayers as orderedStudioLayers } from '../../artwork/focus/focusLayerOrder.js';

export function studioLayerOperationAvailability(grid, placementId) {
  const visible = orderedStudioLayers(
    (Array.isArray(grid?.placements) ? grid.placements : [])
      .filter((placement) => placement.visibility === SYSTEM_WORKFLOW_VISIBILITY.PUBLIC),
  );
  const selectedIndex = visible.findIndex((placement) => placement.id === placementId);
  const unavailable = Object.freeze({ BACK: false, BACKWARD: false, FORWARD: false, FRONT: false });
  if (selectedIndex < 0 || visible[selectedIndex].locked) return unavailable;
  const behind = visible.slice(0, selectedIndex);
  const ahead = visible.slice(selectedIndex + 1);
  return Object.freeze({
    BACK: behind.length > 0 && behind.every((placement) => !placement.locked),
    BACKWARD: Boolean(behind.at(-1) && !behind.at(-1).locked),
    FORWARD: Boolean(ahead[0] && !ahead[0].locked),
    FRONT: ahead.length > 0 && ahead.every((placement) => !placement.locked),
  });
}
