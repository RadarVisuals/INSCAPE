import CompositionDocumentCanvas from '../studio/composition/CompositionDocumentCanvas.jsx';
import { useCompositionPresentation } from '../studio/composition/CompositionPresentation.jsx';

export default function NativeComposition({ composition, interactive, layoutWidth, paintScale }) {
  const context = useCompositionPresentation();
  return <CompositionDocumentCanvas composition={composition} layoutWidth={layoutWidth} paintScale={paintScale}
    onOpenSource={interactive ? context?.onOpenSource : undefined} />;
}
