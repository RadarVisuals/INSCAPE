const pointsStay = count => count === 1 ? ' Its camera point does not move along; set it again afterwards.'
  : ` Its ${count} camera points do not move along; set them again afterwards.`;

// Asked before a scape without an empty cell changes for its door. `loses` counts
// what does not simply move along (doorNeeds.js).
export default function DoorColumnQuestion({ name, loses, className, onAdd, onCancel }) {
  return <div className={className} role="group" aria-label="Room for your profile card">
    <span>“{name}” has no empty cell for your profile card. Add a column for it? All its works stay, a little smaller.
      {loses.texts > 0 && ' Check its texts afterwards: in a narrower cell the last lines can fall away.'}
      {loses.points > 0 && pointsStay(loses.points)} Undo on that scape takes the column back.</span>
    <button type="button" autoFocus onClick={onAdd}>Add a column</button>
    <button type="button" onClick={onCancel}>Cancel</button>
  </div>;
}
