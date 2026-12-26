import { useEffect, useState } from 'react';
import { ARTICLE_FONTS } from '../text/domain/article.js';
import { luksoEnvioAttributeRepository } from '../../library/data/luksoEnvioAttributeRepository.js';
import { workStats, workTraits } from './nftDetails.js';
import { useLivePicture } from '../../artwork/livePictures.js';
import { keptMedia } from '../../publication/domain/livePicture.js';
import './nftDetailsCard.css';

// The parts a details cell can show. All of them for now; each part stands
// on its own, so a later cell can show only the traits, or only the story.
export const DETAILS_PARTS = ['heading', 'stats', 'description', 'traits'];

function Heading({ asset }) {
  return <header className="nft-details-heading">
    {asset.collectionName && asset.collectionName !== asset.name && <p className="nft-details-collection">{asset.collectionName}</p>}
    <h2>{asset.name || 'Untitled'}</h2>
  </header>;
}

function Description({ asset }) {
  const text = asset.description?.trim();
  return text ? <p className="nft-details-description">{text}</p> : null;
}

// Figures such as a Burnt Pix's iterations and fees burnt, set large.
function Stats({ asset }) {
  const stats = workStats(asset);
  if (!stats.length) return null;
  return <dl className="nft-details-stats">
    {stats.map(stat => <div key={stat.name}><dd>{stat.value}</dd><dt>{stat.name}</dt></div>)}
  </dl>;
}

function Traits({ asset }) {
  const traits = workTraits(asset);
  if (!traits.length) return null;
  return <dl className="nft-details-traits">
    {traits.map((trait, index) => <div key={`${trait.name}-${index}`}>
      <dt>{trait.name}</dt><dd>{trait.value}</dd>
    </div>)}
  </dl>;
}

// A work placed before its attributes were kept (curated Library copies left
// them out) reads them from the LUKSO indexer, once per NFT.
const liveAttributes = new Map();
function readAttributes(id) {
  if (!liveAttributes.has(id)) {
    liveAttributes.set(id, luksoEnvioAttributeRepository.enrich([id])
      .then(found => found.find(entry => entry.id === id)?.attributes || [])
      .catch(() => { liveAttributes.delete(id); return []; }));
  }
  return liveAttributes.get(id);
}

function useWithAttributes(placed) {
  // The traits of a work on the blockchain are those of the picture shown.
  const live = useLivePicture(placed && keptMedia(placed).url);
  const asset = live.attributes ? { ...placed, attributes: live.attributes } : placed;
  const waiting = live.live && !live.attributes && !live.failed;
  const id = asset?.tokenId && !asset.attributes?.length && !waiting ? asset.stableAssetId : null;
  const [found, setFound] = useState(null);
  useEffect(() => {
    if (!id) return undefined;
    let open = true;
    readAttributes(id).then(attributes => { if (open) setFound({ id, attributes }); });
    return () => { open = false; };
  }, [id]);
  return id && found?.id === id && found.attributes.length ? { ...asset, attributes: found.attributes } : asset;
}

const PART = { heading: Heading, stats: Stats, description: Description, traits: Traits };

// The details of the work another cell shows. A new work fades in.
export default function NftDetailsCard({ asset: placed, font = null, ink = '#ecebe6', parts = DETAILS_PARTS, empty = 'No work on this page.' }) {
  const asset = useWithAttributes(placed);
  const family = ARTICLE_FONTS.find(item => item.id === font)?.family;
  const style = { '--tile-ink': ink, ...(family && { '--card-heading-font': `'${family}'` }) };
  return <div className="nft-details" style={style}>
    {asset ? <div key={asset.stableAssetId || asset.name} className="nft-details-body">
      {parts.map(part => {
        const Part = PART[part];
        return Part ? <Part key={part} asset={asset} /> : null;
      })}
    </div> : <p className="nft-details-empty">{empty}</p>}
  </div>;
}
