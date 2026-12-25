import { doorWorks } from '../../profile/doors.js';
import LayerThumbnail from '../editor/LayerThumbnail.jsx';

const nameOf = work => work.artwork.asset.name || work.name || 'Untitled';

// What the tile of a scape with the profile card shows: the scape itself, or one
// of its works (`chosen`), which makes the tile a door to it. There is no `door`,
// the work it shows, while the scape is without the card or without works.
export default function TileShowsChoice({ name, draft, chosen, door, disabled, onChoose }) {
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
      ? `This page is not open yet: “${name}” needs a work, and a cell with your Profile text. Until then the tile shows the whole scape.`
      : door ? `Visitors click this tile and go to “${name}” as a page, with your profile card as the way back. Camera points, notes and information of that scape do not show on the page.`
      : 'Visitors open this scape as one work. Pick a work here to make the scape a page: the tile then shows that work, and visitors go to the page.'}</p>
  </div>;
}
