import { lazy, Suspense, useRef, useState } from 'react';
import useProfileLibrary from '../library/useProfileLibrary.js';
import { resolveLibraryImageAsset } from '../library/resolveLibraryImageAsset.js';

const LibraryPicker = lazy(() => import('../library/ProfileLibraryPicker.jsx'));

// Choose one image from the Library outside the editor. open(label, use)
// shows the Library; use(asset, input) receives the chosen image and may
// throw to keep the Library open with the problem shown. side says where the
// window opens: 'left' (default) or 'right'.
export default function useLibraryPicker({ profileAddress, reviewAssets, reviewCategories, side, onError }) {
  const [request, setRequest] = useState(null);
  const target = useRef(null);
  const library = useProfileLibrary({ profileAddress, libraryOpen: Boolean(request), curatedPicker: true, reviewAssets, reviewCategories });
  const open = (label, receive) => {
    const current = { label, scope: `studio-pick:${crypto.randomUUID()}` };
    setRequest(current);
    target.current = { captureTarget: () => ({
      async placeAsset(input, dimensions) {
        try {
          const asset = await resolveLibraryImageAsset(input, dimensions);
          await receive(asset, input, dimensions);
          setRequest(null);
          return true;
        } catch (failure) {
          onError?.(failure.message);
          return false;
        }
      },
    }) };
  };
  const element = request && <Suspense fallback={<p role="status">Opening Library…</p>}>
    <LibraryPicker library={library} side={side} label={request.label} placementScope={request.scope}
      placementTargetRef={target} onClose={() => setRequest(null)} />
  </Suspense>;
  return { open, element };
}
