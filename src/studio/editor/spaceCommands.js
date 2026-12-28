import { addTextModule } from '../text/textSession.js';
import { interfaceTheme } from '../../app/theme/interfaceTheme.js';
import { compositionTextDefaults } from '../composition/compositionTextDefaults.js';
import { assertCellTakesWorks } from '../composition/scapeTiles.js';
import { MAX_TEXT_MODULES } from '../text/domain/article.js';
import { addImageModule } from '../image/imageModuleSession.js';
import { MAX_IMAGE_MODULES } from '../image/imageModule.js';
import { MAX_SHAPES, isShapeCommand, SHAPE_COMMAND_KINDS } from '../shape/shapes.js';
import { addShape } from '../shape/shapeSession.js';

// Receives the active composition's scoped writer and explicit host actions.
// Module sessions keep validation, persistence and undo authority.
export default function spaceCommands({
  store,
  draft,
  profileAddress,
  workspaceRef,
  setNotice,
  activateArtwork,
  onTextAdded,
  setTextToolsOpen,
  openLibrary,
  openPreview,
  setWorkspaceMenu,
}) {
  // One creation menu/dispatcher serves both the context menu and toolbar.
  const addCommands = [
    {
      disabled: (draft.texts?.length || 0) >= MAX_TEXT_MODULES,
      id: 'text',
      label: 'Text',
    },
    {
      disabled: (draft.imageModules?.length || 0) >= MAX_IMAGE_MODULES,
      id: 'image',
      label: 'Image',
    },
    { disabled: (draft.shapes?.length || 0) >= MAX_SHAPES, id: 'shape', label: 'Rectangle' },
    {
      disabled: (draft.shapes?.length || 0) >= MAX_SHAPES,
      id: 'shape-grid',
      label: 'Lines',
    },
  ];
  const runCommand = (id, placement) => {
    try {
      switch (id) {
        case 'text': {
          assertCellTakesWorks(draft, placement?.cellId ?? store.getEditingCell?.());
          const textId = addTextModule(
            store,
            profileAddress,
            placement,
            compositionTextDefaults(draft, store.getEditingCell?.(), interfaceTheme.getSnapshot().mode, store.getCompositionId?.())
          );
          activateArtwork(textId);
          onTextAdded?.(textId);
          setTextToolsOpen(true);
          break;
        }
        case 'image':
          activateArtwork(addImageModule(store, profileAddress));
          break;
        default:
          if (isShapeCommand(id))
            activateArtwork(
              addShape(store, profileAddress, {
                ...placement,
                kind: SHAPE_COMMAND_KINDS[id],
              })
            );
      }
    } catch (error) {
      setNotice(error.message);
    }
    if (id === 'library') openLibrary();
    if (id === 'preview') openPreview(workspaceRef.current);
    setWorkspaceMenu(null);
  };

  return { addCommands, runCommand };
}
