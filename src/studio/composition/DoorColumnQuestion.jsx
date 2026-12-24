// Asked before a scape without an empty cell changes for its door.
export default function DoorColumnQuestion({ name, className, onAdd, onCancel }) {
  return <div className={className} role="group" aria-label="Room for your profile card">
    <span>“{name}” has no empty cell for your profile card. Add a column for it? All its works stay, a little smaller.</span>
    <button type="button" autoFocus onClick={onAdd}>Add a column</button>
    <button type="button" onClick={onCancel}>Cancel</button>
  </div>;
}
