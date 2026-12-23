import { useEffect, useMemo, useRef } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import useMediaQuery from '../ui/useMediaQuery.js';
import { canvasArtworkSources } from './canvasPresentationModel.js';
import { EditorMetadataContent } from '../artwork/EditorMetadataModule.jsx';
import { resolvePublishedAssetUrl } from '../publication/domain/publishedAssetUrl.js';
import '../studio/text/fonts.css';

// The information of a work, beside it: at the right, or from the bottom on an
// upright phone (workViewer.css). It never lies over the work.
export default function WorkInformation({ id, entry, artist, leaving, onClose }) {
  const panel = useRef(null), Tuck = useMediaQuery('(max-width: 700px) and (orientation: portrait)') ? ChevronDown : ChevronRight;
  const sources = useMemo(() => canvasArtworkSources(entry.model), [entry.model]);
  const work = entry.artwork ? sources[0] : null;
  const subtitle = work ? work.dossier?.collection : artist;
  useEffect(() => { panel.current?.focus({ preventScroll: true }); }, []);
  return <aside ref={panel} id={id} className="work-information" data-leaving={leaving || undefined} tabIndex={-1} aria-label={`About ${entry.name}`}>
    <header>
      <div><h2>{entry.name}</h2>{subtitle && subtitle !== entry.name && <p>{subtitle}</p>}</div>
      <button type="button" className="work-button" aria-label="Close information" onClick={onClose}><Tuck aria-hidden="true" /></button>
    </header>
    {work ? <SourceDetails source={work} /> : <>
      {entry.introduction?.trim() && <p className="work-information-description">{entry.introduction}</p>}
      {sources.length > 0 && <section className="work-information-sources"><h3>{sources.length === 1 ? 'Work' : 'Works'}</h3>
        {sources.map(source => <details key={source.id}>
          <summary>
            {source.media && <img src={resolvePublishedAssetUrl(source.media)} alt="" loading="lazy" />}
            <span>{source.name}{source.dossier?.collection && <small>{source.dossier.collection}</small>}</span>
          </summary>
          <SourceDetails source={source} />
        </details>)}
      </section>}
    </>}
  </aside>;
}

const SourceDetails = ({ source }) => source.dossier
  ? <EditorMetadataContent dossier={source.dossier} titled={false} /> : <p>Source information is unavailable.</p>;
