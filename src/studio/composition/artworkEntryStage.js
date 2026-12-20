// Where an entered work stands on the screen: the largest box of the work's
// own proportions that fits the viewport inside a margin, centred. A phone has
// no room for a margin, and a work that follows its window gets all of it.
export function artworkEntryStage(media, viewport, followsWindow = false) {
  if (followsWindow) return { ...viewport, left: 0, top: 0 };
  const margin = Math.min(viewport.width, viewport.height) < 500 ? 0 : 32;
  const width = Math.max(1, viewport.width - margin * 2), height = Math.max(1, viewport.height - margin * 2);
  const ratio = media?.width > 0 && media?.height > 0 ? media.width / media.height : width / height;
  const fitted = width / height > ratio ? { width: height * ratio, height } : { width, height: width / ratio };
  return { ...fitted, left: (viewport.width - fitted.width) / 2, top: (viewport.height - fitted.height) / 2 };
}

// The move that puts the stage back over the cell the work came from.
export function artworkEntryReturn(from, stage) {
  const scale = Math.min(from.width / stage.width, from.height / stage.height);
  const dx = from.left + from.width / 2 - (stage.left + stage.width / 2);
  const dy = from.top + from.height / 2 - (stage.top + stage.height / 2);
  return `translate(${dx}px, ${dy}px) scale(${scale})`;
}

// A press that travelled is a swipe or a drag, never a click on the work.
export const ARTWORK_CLICK_SLOP = 6;
export const pressTravelled = (start, end) => !start
  || Math.hypot(end.x - start.x, end.y - start.y) > ARTWORK_CLICK_SLOP;
