const pointsStay = count => count === 1 ? ' Its camera point does not move along; set it again afterwards.'
  : ` Its ${count} camera points do not move along; set them again afterwards.`;

// Asked before a scape without an empty cell changes for its door. `loses` counts
// what does not simply move along (doorNeeds.js).
export default function DoorColumnQuestion({ name, loses, className, onAdd, onCancel }) {
  return <div className={className} role="group" aria-label="Room for your profile card">
    <span>In a folder your profile card is the way back, and “{name}” has no empty cell for it. Add a column for the card? All works stay, a little smaller.
      {loses.texts > 0 && ' Check its texts afterwards: in a narrower cell the last lines can fall away.'}
      {loses.points > 0 && pointsStay(loses.points)}</span>
    <button type="button" autoFocus onClick={onAdd}>Add a column</button>
    <button type="button" onClick={onCancel}>Cancel</button>
  </div>;
}
