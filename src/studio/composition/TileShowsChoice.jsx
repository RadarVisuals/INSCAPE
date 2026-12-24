import { doorWorks } from '../../profile/doors.js';
import LayerThumbnail from '../editor/LayerThumbnail.jsx';

const nameOf = work => work.artwork.asset.name || work.name || 'Untitled';

// What the tile of a scape with the profile card shows: the scape itself, or one
// of its works (`chosen`), which makes the tile a door to it. There is no `door`,
// the work it shows, while the scape is without the card or without works.
export default function TileShowsChoice({ draft, chosen, door, disabled, onChoose }) {
  const picked = chosen ? door?.id : null;
  const choice = (work, label, content) => <button key={work || 'scape'} type="button" title={label} aria-label={label}
    aria-pressed={picked === work} disabled={disabled} onClick={() => onChoose(work)}>{content}</button>;
  return <div className="tile-shows" role="group" aria-label="This tile shows">
    {choice(null, 'The whole scape', 'The whole scape')}
    <div className="tile-shows-works">
      {draft && doorWorks(draft).map(work => choice(work.id, nameOf(work),
        <LayerThumbnail items={[{ id: work.id, key: 'imageModules', record: work }]} />))}
    </div>
    <p className="space-inspector-muted">{chosen && !door
      ? 'This door is closed: its scape needs a cell with your Profile text, and a work. Until then the tile shows the whole scape. Pick “The whole scape” to take the door away.'
      : door ? 'This tile is a door: visitors go to this scape as a page, with your profile card along. Its camera points, notes and information do not show there.'
      : 'Visitors open this scape as a work. Pick one of its works to make this tile a door to it.'}</p>
  </div>;
}
