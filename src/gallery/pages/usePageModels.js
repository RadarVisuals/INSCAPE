import { useMemo, useRef } from 'react';
import { compositionPageDocument, compositionPages } from '../../studio/composition/compositionPages.js';
import { profilePageView } from '../../studio/composition/profilePage.js';
import { compositionOverviewModel } from '../compositionOverviewModel.js';

// Every page as it is painted, by page id. A page that did not change keeps its
// model, so changing one page does not draw the others again.
export default function usePageModels(scape, mode) {
  const drawn = useRef(new Map());
  return useMemo(() => {
    drawn.current = new Map(compositionPages(scape).map(({ id }, index) => {
      const view = profilePageView(compositionPageDocument(scape, index), mode), text = JSON.stringify(view);
      const known = drawn.current.get(id);
      return [id, known?.text === text ? known : { text, model: compositionOverviewModel(view) }];
    }));
    return [...drawn.current].map(([id, { model }]) => ({ id, model }));
  }, [scape, mode]);
}
