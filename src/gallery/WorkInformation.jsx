import { useEffect, useMemo, useRef } from 'react';
import { canvasArtworkSources } from './canvasPresentationModel.js';
import { useCompositionPresentation } from '../studio/composition/CompositionPresentation.jsx';
import { EditorMetadataContent } from '../artwork/EditorMetadataModule.jsx';
import LiveImage from '../artwork/LiveImage.jsx';
import { resolvePublishedAssetUrl } from '../publication/domain/publishedAssetUrl.js';

const same = (a, b) => a?.trim().toLowerCase() === b?.trim().toLowerCase();

// The information of a work, like the text on the wall beside it: at the left,
// or from the bottom on an upright phone (workViewer.css).
export default function WorkInformation({ id, entry, artist, leaving }) {
  const panel = useRef(null);
  const sources = useMemo(() => canvasArtworkSources(entry.model), [entry.model]);
  const maker = useCompositionPresentation()?.snapshot?.profileAddress;
  const work = entry.artwork ? sources[0] : null;
  // The maker of a scape is named here only when no work below names them.
  const named = sources.some(source => source.dossier?.creators?.some(creator => same(creator.address, maker) || same(creator.name, artist)));
  const subtitle = work ? work.dossier?.collection : !named && artist;
  useEffect(() => { panel.current?.focus({ preventScroll: true }); }, []);
  // What it covers of the header cannot be reached meanwhile.
  useEffect(() => {
    const header = panel.current.closest('.visitor-publication')?.querySelector(':scope > .visitor-header');
    if (leaving || !header) return undefined;
    const buttons = [...header.querySelectorAll('button, a')];
    const cover = () => {
      const { right, top, bottom } = panel.current.getBoundingClientRect();
      for (const button of buttons) {
        const place = button.getBoundingClientRect();
        button.inert = place.left < right && place.bottom > top && place.top < bottom;
      }
    };
    cover();
    window.addEventListener('resize', cover);
    return () => {
      window.removeEventListener('resize', cover);
      for (const button of buttons) button.inert = false;
    };
  }, [leaving]);
  return <aside ref={panel} id={id} className="work-information" data-leaving={leaving || undefined} tabIndex={-1} aria-label={`About ${entry.name}`}>
    <div className="work-information-text">
      <h2>{entry.name}</h2>
      <div className="work-information-body">
        {subtitle && !same(subtitle, entry.name) && <p className="work-information-subtitle">{subtitle}</p>}
        {!work && entry.introduction?.trim() && <p className="work-information-introduction">{entry.introduction}</p>}
        {work ? <SourceDetails source={work} />
          : sources.length === 1 ? <section><div className="work-information-source"><SourceName source={sources[0]} /></div><SourceDetails source={sources[0]} /></section>
          : sources.map((source, index) => <details key={source.id} name={id} open={index === 0}>
            <summary className="work-information-source"><SourceName source={source} /></summary>
            <SourceDetails source={source} />
          </details>)}
      </div>
    </div>
  </aside>;
}

const SourceName = ({ source: { name, media, dossier } }) => <>
  {media && <LiveImage src={resolvePublishedAssetUrl(media)} alt="" loading="lazy" />}
  <span>{name}{dossier?.collection && !same(dossier.collection, name) && <small>{dossier.collection}</small>}</span>
</>;

const SourceDetails = ({ source }) => source.dossier
  ? <EditorMetadataContent dossier={source.dossier} titled={false} /> : <p>Source information is unavailable.</p>;
