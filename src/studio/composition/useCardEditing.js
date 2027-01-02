import { useCallback, useEffect, useMemo } from 'react';
import { CARD_TEXTS } from '../../profile/identity/domain/identityEdits.js';
import CardField from './CardField.jsx';
import { showsText } from './profileTileLayout.js';

// Pictures on the card: a click chooses another one.
const PICTURES = ['logo', 'wordmark', 'avatar'];

// The text or picture of a card under a point on the screen.
function fieldAt(card, { x, y }) {
  const found = [...card.querySelectorAll('[data-card-field]')].filter(node => {
    const box = node.getBoundingClientRect();
    return x >= box.left - 4 && x <= box.right + 4 && y >= box.top - 2 && y <= box.bottom + 2;
  });
  return found.at(-1)?.dataset.cardField || null;
}

// Typing on the selected profile card. The field that is open lives beside the
// cells (EditorCellsContext), so the Inspector can open one too. Every letter
// is saved at once and one field is one undo step, so leaving loses nothing.
export default function useCardEditing({ context, selected, disabled, host, onError }) {
  const { store, cardField, setCardField, pickCardPicture } = context;
  const card = selected?.tile === 'profile' && !disabled ? selected : null;
  const active = card && cardField?.cellId === card.id ? cardField.field : null;
  useEffect(() => {
    if (cardField && cardField.cellId !== card?.id) setCardField(null);
  }, [cardField, card?.id, setCardField]);

  const save = useCallback(change => {
    try {
      store.editIdentity(change);
      onError('');
    } catch (failure) { onError(failure.message); }
  }, [store, onError]);
  const close = useCallback(field => setCardField(current => (current?.field === field ? null : current)), [setCardField]);
  const cardId = card?.id;
  const hide = useCallback(field => {
    // The card itself may be gone by the time its field closes.
    if (!store.getComposition()?.cells.some(cell => cell.id === cardId && cell.tile === 'profile')) return;
    try {
      store.editBento('cellProfileLayout', [cardId, { [field]: false }], store.getGeneration());
    } catch (failure) { onError(failure.message); }
  }, [store, cardId, onError]);
  const layout = card?.profileLayout;
  const point = active ? cardField.point : null;
  const edit = useMemo(() => cardId && {
    Field: CardField, active, point, save, hide, close,
    typed: field => CARD_TEXTS[field].typed(store.getComposition().identityPresentation),
    hides: field => !showsText(layout, field),
    begin: store.beginHistoryGroup, end: store.endHistoryGroup,
  }, [cardId, layout, active, point, save, hide, close, store]);

  // Opens what lies under the pointer. False where there is nothing to change.
  const openAt = (cellId, event) => {
    const node = host.current?.querySelector(`[data-cell-id="${CSS.escape(cellId)}"]`);
    const point = { x: event.clientX, y: event.clientY };
    const field = node && fieldAt(node, point);
    if (!field) return false;
    if (PICTURES.includes(field)) pickCardPicture(field);
    else setCardField({ cellId, field, point });
    return true;
  };
  // The first text on the card, for a maker who uses the keyboard.
  const openFirst = cellId => {
    const node = host.current?.querySelector(`[data-cell-id="${CSS.escape(cellId)}"]`);
    const field = [...node?.querySelectorAll('[data-card-field]') || []].map(item => item.dataset.cardField)
      .find(name => !PICTURES.includes(name));
    if (field) setCardField({ cellId, field });
  };
  return { edit, active, openAt, openFirst, close };
}
