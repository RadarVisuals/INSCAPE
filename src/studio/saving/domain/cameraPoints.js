import { isRecord as record, hasAllowedKeys as exact } from '../../../app/recordValidation.js';
import { validCanvasGroupName } from './canvasGroups.js';

export const MAX_CAMERA_POINTS = 32;
const coordinate = value => Number.isFinite(value) && Math.abs(value) <= 1e7;
const position = value => exact(value, ['left', 'top']) && coordinate(value.left) && coordinate(value.top);
export const validSpaceViewRegion = value => exact(value, ['left', 'top', 'width', 'height'])
  && coordinate(value.left) && coordinate(value.top)
  && [value.width, value.height].every(n => Number.isFinite(n) && n > 0 && n <= 1e7);

export function cameraPointAnchor(content, follow, getFrame) {
  const groups = Array.isArray(content?.canvasGroups) ? content.canvasGroups : [];
  const group = groups.find(item => item?.id === follow?.groupId);
  if (!Array.isArray(group?.memberIds) || !follow) return null;
  const texts = Array.isArray(content.canvas?.texts) ? content.canvas.texts : [];
  const ids = group.memberIds.flatMap(id => {
    const text = texts.find(item => item?.id === id);
    return [id, ...(Array.isArray(text?.frames) ? text.frames.map(frame => frame?.id) : [])];
  });
  if (!ids.includes(follow.anchorId)) return null;
  if (group.position) return group.position;
  const live = getFrame?.(follow.anchorId);
  if (live) return { left: live.left, top: live.top };
  const layout = content.canvas;
  for (const key of ['shapes', 'imageModules', 'texts']) {
    for (const item of Array.isArray(layout?.[key]) ? layout[key] : []) {
      if (!record(item)) continue;
      if (item.id === follow.anchorId) return item.window || item.position || null;
      const frame = Array.isArray(item.frames) && item.frames.find(frame => frame?.id === follow.anchorId);
      if (frame) return frame.window || frame.position || null;
    }
  }
  return null;
}

export function resolveCameraPoint(point, content, getFrame) {
  if (!point) return null;
  const anchor = point.follow && cameraPointAnchor(content, point.follow, getFrame);
  if (!anchor) return point.view;
  return { ...point.view, left: point.view.left + anchor.left - point.follow.origin.left,
    top: point.view.top + anchor.top - point.follow.origin.top };
}

// Saved camera points of one composition: { points: [...], startId }.
// Where the Camera points panel sits on screen is an editor preference,
// not part of the composition (see editor/cameraPointsPanel.js).
export function validCameraPoints(value, content, published = false) {
  if (!exact(value, ['points', 'startId']) || !Array.isArray(value.points) || value.points.length > MAX_CAMERA_POINTS) return false;
  const ids = new Set();
  for (const item of value.points) {
    if (!exact(item, ['id', 'name', 'view', ...(published ? [] : ['visibility'])], ['follow'])
      || !/^camera-point:[A-Za-z0-9_-]{1,80}$/u.test(item.id) || ids.has(item.id)
      || !validCanvasGroupName(item.name) || !validSpaceViewRegion(item.view)
      || !published && !['PUBLIC', 'PRIVATE'].includes(item.visibility)) return false;
    if (Object.hasOwn(item, 'follow') && (!exact(item.follow, ['groupId', 'anchorId', 'origin'])
      || !/^canvas-group:[A-Za-z0-9_-]{1,80}$/u.test(item.follow.groupId)
      || typeof item.follow.anchorId !== 'string' || !item.follow.anchorId.length || item.follow.anchorId.length > 160
      || !position(item.follow.origin) || published && !cameraPointAnchor(content, item.follow))) return false;
    ids.add(item.id);
  }
  return value.startId === null || ids.has(value.startId);
}

export const emptyCameraPoints = () => ({ points: [], startId: null });

export function projectCameraPoints(value, publicContent) {
  if (!value) return undefined;
  const points = value.points.filter(item => item.visibility === 'PUBLIC'
    && (!item.follow || cameraPointAnchor(publicContent, item.follow)))
    .map(({ visibility: _visibility, ...item }) => structuredClone(item));
  // Without public points nothing about them is published.
  if (!points.length) return undefined;
  return { points, startId: points.some(item => item.id === value.startId) ? value.startId : null };
}

export function restoreCameraPoints(published, current) {
  if (!published) return current ? { startId: null, points: current.points.map(item => ({ ...structuredClone(item), visibility: 'PRIVATE' })) } : undefined;
  const ids = new Set(published.points.map(item => item.id));
  const privateItems = (current?.points || []).filter(item => !ids.has(item.id)).map(item => ({ ...item, visibility: 'PRIVATE' }));
  const points = [...published.points.map(item => ({ ...structuredClone(item), visibility: 'PUBLIC' })), ...structuredClone(privateItems)];
  // Never silently discard private camera points to make a restoration fit.
  if (points.length > MAX_CAMERA_POINTS) throw new Error('Restoring would exceed 32 camera points. Remove a local camera point first.');
  return { points, startId: published.startId };
}
