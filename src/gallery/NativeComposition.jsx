import { useContext, useMemo } from 'react';
import { useInterfaceTheme } from '../app/theme/interfaceTheme.js';
import CompositionDocumentCanvas from '../studio/composition/CompositionDocumentCanvas.jsx';
import { DarkSurroundings, useCompositionPresentation } from '../studio/composition/CompositionPresentation.jsx';
import { readablePage } from '../studio/composition/profilePage.js';

export default function NativeComposition({ composition, interactive, layoutWidth, paintScale, fit, showing }) {
  const context = useCompositionPresentation();
  const dark = useContext(DarkSurroundings), theme = useInterfaceTheme().mode, mode = dark ? 'dark' : theme;
  const readable = useMemo(() => readablePage(composition, mode), [composition, mode]);
  return <CompositionDocumentCanvas composition={readable} mode={mode} layoutWidth={layoutWidth} paintScale={paintScale}
    profileAddress={context?.snapshot?.profileAddress} interactive={interactive} fit={fit} showing={showing}
    onOpenSource={interactive ? context?.onOpenSource : undefined} onOpenArtwork={interactive ? context?.onOpenArtwork : undefined} />;
}
