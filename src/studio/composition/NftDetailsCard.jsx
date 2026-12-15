import { ARTICLE_FONTS } from '../text/domain/article.js';
import { workStats, workTraits } from './nftDetails.js';
import './nftDetailsCard.css';

// The parts a details cell can show. All of them for now; each part stands
// on its own, so a later cell can show only the traits, or only the story.
export const DETAILS_PARTS = ['heading', 'stats', 'description', 'traits'];

function Heading({ asset }) {
  return <header className="nft-details-heading">
    {asset.collectionName && <p className="nft-details-collection">{asset.collectionName}</p>}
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

const PART = { heading: Heading, stats: Stats, description: Description, traits: Traits };

// The details of the work another cell shows. A new work fades in.
export default function NftDetailsCard({ asset, font = null, ink = '#ecebe6', parts = DETAILS_PARTS }) {
  const family = ARTICLE_FONTS.find(item => item.id === font)?.family;
  const style = { '--tile-ink': ink, ...(family && { '--card-heading-font': `'${family}'` }) };
  return <div className="nft-details" style={style}>
    {asset ? <div key={asset.stableAssetId || asset.name} className="nft-details-body">
      {parts.map(part => {
        const Part = PART[part];
        return Part ? <Part key={part} asset={asset} /> : null;
      })}
    </div> : <p className="nft-details-empty">No work on this page.</p>}
  </div>;
}
