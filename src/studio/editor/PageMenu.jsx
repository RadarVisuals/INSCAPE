import { useEditorCells } from '../composition/EditorCellsContext.jsx';
import { pageDoors } from '../../profile/doors.js';
import { LANDING_ID } from '../saving/domain/compositionCollection.js';
import { EditorSelectMenu } from './EditorWorkspaceControls.jsx';

const ADD = 'add-page';

// The Profile page and the pages behind its tiles, to go from one to the
// other. Nothing for a scape that is not one of them.
export default function PageMenu({ activeId, disabled, onSelect }) {
  const cells = useEditorCells();
  const landing = activeId === LANDING_ID;
  const doors = landing ? pageDoors(cells.store.getComposition(), cells.scapeSnapshot.entries) : cells.doors?.doors;
  if (!doors) return null;
  const options = [
    { value: LANDING_ID, label: 'Profile page' },
    ...doors.map(({ id, name }) => ({ value: id, label: name })),
    ...(landing ? [{ value: ADD, label: '+ Add a page' }] : []),
  ];
  return <EditorSelectMenu flat compact palette="editor" className="editor-page-menu" label="Page" value={activeId}
    options={options} disabled={disabled} onChange={id => (id === ADD ? cells.addPage() : onSelect(id))} />;
}
