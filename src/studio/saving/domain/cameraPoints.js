import { isRecord as record, hasAllowedKeys as exact } from '../../../app/recordValidation.js';
import { validCanvasGroupName } from './canvasGroups.js';

export const MAX_CAMERA_POINTS = 32;
// A short note visitors read when they come close to the point.
export const NOTE_MAX_LENGTH = 280;
export const DEFAULT_NOTE_COLOR = '#ffffff';
const validNote = note => typeof note === 'string' && note === note.trim()
  && note.length > 0 && note.length <= NOTE_MAX_LENGTH && !/[\u0000-\u0009\u000b-\u001f\u007f]/u.test(note);
const coordinate = value => Number.isFinite(value) && Math.abs(value) <= 1e7;
const position = value => exact(value, ['left', 'top']) && coordinate(value.left) && coordinate(value.top);
export const validSpaceViewRegion = value => exact(value, ['left', 'top', 'width', 'height'])
  && coordinate(value.left) && coordinate(value.top)
  && [value.width, value.height].every(n => Number.isFinite(n) && n > 0 && n <= 1e7);

export function cameraPointAnchor(content, follow, getFrame) {
  const groups = Array.isArray(content?.canvasGroups) ? content.canvasGroups : [];
  const group = groups.find(item => item?.id === follow?.groupId);
  if (!Array.isArray(group?.memberIds) || !follow) return null;
  if (!group.memberIds.includes(follow.anchorId)) return null;
  if (group.position) return group.position;
  const live = getFrame?.(follow.anchorId);
  if (live) return { left: live.left, top: live.top };
  const layout = content.canvas;
  for (const key of ['shapes', 'imageModules', 'texts']) {
    for (const item of Array.isArray(layout?.[key]) ? layout[key] : []) {
      if (!record(item)) continue;
      if (item.id === follow.anchorId) return item.frame || item.position || null;
      const frame = Array.isArray(item.frames) && item.frames.find(frame => frame?.id === follow.anchorId);
      if (frame) return frame.frame || frame.position || null;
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

// The place of a point's dot on the work, moved along with its view.
export function resolveCameraSpot(point, content, getFrame) {
  if (!point.spot) return null;
  const view = resolveCameraPoint(point, content, getFrame);
  return { left: point.spot.left + view.left - point.view.left, top: point.spot.top + view.top - point.view.top };
}

// Saved camera points of one composition: { points: [...], startId, tour? }.
// A point can carry a `note`, shown at its `spot` on the work, or in the middle
// of its view. All notes of a scape share one `color`.
// The tour plays the points in order, over and over: `travel` seconds from one
// to the next and `pause` seconds at each.
export const CAMERA_TOUR_LIMITS = Object.freeze({ travel: Object.freeze({ min: .5, max: 20 }), pause: Object.freeze({ min: 0, max: 60 }) });
export const DEFAULT_CAMERA_TOUR = Object.freeze({ travel: 2.5, pause: 3 });
const seconds = (value, { min, max }) => Number.isFinite(value) && value >= min && value <= max;
export const validCameraTour = value => exact(value, ['travel', 'pause'])
  && seconds(value.travel, CAMERA_TOUR_LIMITS.travel) && seconds(value.pause, CAMERA_TOUR_LIMITS.pause);

export function validCameraPoints(value, content, published = false) {
  if (!exact(value, ['points', 'startId'], ['tour', 'color']) || !Array.isArray(value.points) || value.points.length > MAX_CAMERA_POINTS) return false;
  if (Object.hasOwn(value, 'tour') && !validCameraTour(value.tour)) return false;
  if (Object.hasOwn(value, 'color') && !/^#[\da-f]{6}$/u.test(value.color)) return false;
  const ids = new Set();
  for (const item of value.points) {
    if (!exact(item, ['id', 'name', 'view', ...(published ? [] : ['visibility'])], ['follow', 'note', 'spot'])
      || !/^camera-point:[A-Za-z0-9_-]{1,80}$/u.test(item.id) || ids.has(item.id)
      || Object.hasOwn(item, 'spot') && !position(item.spot)
      || Object.hasOwn(item, 'note') && !validNote(item.note)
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

// What all points of a scape have in common.
const shared = ({ tour, color }) => ({ ...(tour && { tour: { ...tour } }), ...(color && { color }) });
export const emptyCameraPoints = () => ({ points: [], startId: null });

export function projectCameraPoints(value, publicContent) {
  if (!value) return undefined;
  const points = value.points.filter(item => item.visibility === 'PUBLIC'
    && (!item.follow || cameraPointAnchor(publicContent, item.follow)))
    .map(({ visibility: _visibility, ...item }) => structuredClone(item));
  // Without public points nothing about them is published.
  if (!points.length) return undefined;
  return { points, startId: points.some(item => item.id === value.startId) ? value.startId : null,
    ...shared(value) };
}

export function restoreCameraPoints(published, current) {
  if (!published) return current ? { startId: null, points: current.points.map(item => ({ ...structuredClone(item), visibility: 'PRIVATE' })),
    ...shared(current) } : undefined;
  const ids = new Set(published.points.map(item => item.id));
  const privateItems = (current?.points || []).filter(item => !ids.has(item.id)).map(item => ({ ...item, visibility: 'PRIVATE' }));
  const points = [...published.points.map(item => ({ ...structuredClone(item), visibility: 'PUBLIC' })), ...structuredClone(privateItems)];
  // Never silently discard private camera points to make a restoration fit.
  if (points.length > MAX_CAMERA_POINTS) throw new Error('Restoring would exceed 32 camera points. Remove a local camera point first.');
  return { points, startId: published.startId, ...shared(published) };
}
