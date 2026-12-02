import CompositionDocumentCanvas from '../../composition/CompositionDocumentCanvas.jsx';
import { useCompositionPresentation } from '../../composition/CompositionPresentation.jsx';

export default function NativeComposition({ composition, interactive, layoutWidth, paintScale }) {
  const context = useCompositionPresentation();
  return <CompositionDocumentCanvas composition={composition} layoutWidth={layoutWidth} paintScale={paintScale}
    onOpenSource={interactive ? context?.onOpenSource : undefined} />;
}
