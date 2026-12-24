import { doorWorks } from '../../profile/doors.js';
import LayerThumbnail from '../editor/LayerThumbnail.jsx';

const nameOf = work => work.artwork.asset.name || work.name || 'Untitled';

// What the tile of a scape with the profile card shows: the scape itself, or one
// of its works, which makes the tile a door to it.
export default function TileShowsChoice({ draft, chosen, disabled, onChoose }) {
  const choice = (work, label, content) => <button key={work || 'scape'} type="button" title={label} aria-label={label}
    aria-pressed={(chosen || null) === work} disabled={disabled} onClick={() => onChoose(work)}>{content}</button>;
  return <div className="tile-shows" role="group" aria-label="This tile shows">
    {choice(null, 'The whole scape', 'The whole scape')}
    <div className="tile-shows-works">
      {doorWorks(draft).map(work => choice(work.id, nameOf(work),
        <LayerThumbnail items={[{ id: work.id, key: 'imageModules', record: work }]} />))}
    </div>
    <p className="space-inspector-muted">{chosen
      ? 'This tile is a door: visitors go to this scape as a page, with your profile card along. Its camera points, notes and information do not show there.'
      : 'Visitors open this scape as a work. Pick one of its works to make this tile a door to it.'}</p>
  </div>;
}
