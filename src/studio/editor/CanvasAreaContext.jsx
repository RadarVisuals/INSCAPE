import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  DEFAULT_CANVAS_AREA,
  SPACE_BOUNDS,
  SPACE_EDITING_BOUNDS,
  canvasArea,
  canvasAreaBounds,
} from '../saving/domain/canvasArea.js';

const Area = createContext({
  area: DEFAULT_CANVAS_AREA,
  bounds: SPACE_BOUNDS,
  editingBounds: SPACE_EDITING_BOUNDS,
});
const noSubscribe = () => () => {};
const empty = Object.freeze({});
export const useCanvasArea = () => useContext(Area);

export function CanvasAreaProvider({ children, store, groupContent }) {
  const draft = useSyncExternalStore(
    store?.subscribe || noSubscribe,
    store?.getSnapshot || (() => groupContent || empty)
  );
  const saved = useMemo(() => canvasArea(draft.canvas), [draft.canvas]);
  const [outsideVisible, setOutsideVisible] = useState(false);
  const [canvasHost, setCanvasHost] = useState(null);
  // A drag preview is disposable and scoped to the exact draft it started on.
  const [preview, setPreview] = useState(null);
  const area = preview?.draft === draft ? preview.area : saved;
  const bounds = useMemo(() => canvasAreaBounds(area), [area]);
  const latestDraft = useRef(draft);
  latestDraft.current = draft;
  const previewArea = useCallback(area => setPreview(area ? { area, draft: latestDraft.current } : null), []);
  const showOutside = Boolean(store) && outsideVisible;
  const value = useMemo(
    () => ({
      area,
      bounds,
      editingBounds: SPACE_EDITING_BOUNDS,
      showOutside,
      setShowOutside: setOutsideVisible,
      canvasHost,
      setCanvasHost,
      setPreview: previewArea,
    }),
    [area, bounds, showOutside, canvasHost, previewArea]
  );
  return <Area.Provider value={value}>{children}</Area.Provider>;
}
