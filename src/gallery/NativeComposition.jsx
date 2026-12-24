import CompositionDocumentCanvas from '../studio/composition/CompositionDocumentCanvas.jsx';
import { useCompositionPresentation } from '../studio/composition/CompositionPresentation.jsx';

export default function NativeComposition({ composition, interactive, layoutWidth, paintScale, fit, showing }) {
  const context = useCompositionPresentation();
  return <CompositionDocumentCanvas composition={composition} layoutWidth={layoutWidth} paintScale={paintScale}
    profileAddress={context?.snapshot?.profileAddress} interactive={interactive} fit={fit} showing={showing}
    onOpenSource={interactive ? context?.onOpenSource : undefined} onOpenArtwork={interactive ? context?.onOpenArtwork : undefined} />;
}
