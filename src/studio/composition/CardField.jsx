import { useLayoutEffect, useRef, useState } from 'react';
import { CARD_TEXTS } from '../../profile/identity/domain/identityEdits.js';
import { canHide } from './profileTileLayout.js';

// The place in a text under a point on the screen.
function caretAt(text, { x, y }) {
  const range = document.createRange();
  let best = text.length;
  let least = Infinity;
  for (let index = 0; index < text.length; index += 1) {
    range.setStart(text, index);
    range.setEnd(text, index + 1);
    const box = range.getBoundingClientRect();
    if (!box.width) continue;
    const down = Math.max(box.top - y, y - box.bottom, 0);
    const away = down * 1000 + Math.abs((box.left + box.right) / 2 - x);
    if (away >= least) continue;
    least = away;
    best = x > (box.left + box.right) / 2 ? index + 1 : index;
  }
  return best;
}

// The words being typed. An unseen copy of them sets the lines and gives the
// field its size, so the text stays exactly where it was.
function CardTyping({ edit, field, text }) {
  const { label, max, save } = CARD_TEXTS[field];
  const own = edit.typed(field);
  const [value, setValue] = useState(() => (own || text).replace(/\s+/gu, ' ').slice(0, max));
  const input = useRef(null);
  const copy = useRef(null);
  const opening = useRef({ own, ...edit });
  const emptied = useRef(false);
  // Emptied, a text leaves the card. Otherwise the Universal Profile's would
  // come back in its place, as if it could not be removed.
  useLayoutEffect(() => {
    emptied.current = !value.trim() && Boolean(text) && canHide(field);
  }, [value, text, field]);
  useLayoutEffect(() => {
    const node = input.current;
    const { own: typed, point, begin, end, hide } = opening.current;
    node.focus({ preventScroll: true });
    // Text of the Universal Profile is there to be replaced.
    if (!typed) node.select();
    else {
      const at = point ? caretAt(copy.current.firstChild, point) : typed.length;
      node.setSelectionRange(at, at);
    }
    begin();
    // However the field closes, and in the same undo step as the typing.
    return () => {
      if (emptied.current) hide(field);
      end();
    };
  }, [field]);
  const type = event => {
    const next = event.target.value.replace(/\s*\n\s*/gu, ' ');
    setValue(next);
    edit.save(presentation => save(presentation, next));
  };
  const keyDown = event => {
    event.stopPropagation();
    if (event.key !== 'Escape' && (event.key !== 'Enter' || event.nativeEvent.isComposing)) return;
    event.preventDefault();
    edit.close(field);
  };
  const hint = `Add ${label}`;
  // The name always shows: left empty, visitors get the Universal Profile's.
  const official = canHide(field) ? '' : text;
  const shown = value ? '' : official || hint;
  return <span className="card-typing">
    <span ref={copy} className="card-typing-copy" aria-hidden="true">{value || shown}</span>
    <textarea ref={input} rows={1} aria-label={hint} placeholder={shown} data-official={official ? '' : undefined} maxLength={max} value={value} spellCheck={false}
      onChange={type} onKeyDown={keyDown} onBlur={() => edit.close(field)} />
  </span>;
}

// One text of the profile card in the editor: as visitors see it, as the field
// in which the maker types, or, while it is empty, as a faint line that only
// the maker sees.
export default function CardField({ edit, field, as: Tag, inner: Inner, text, children, ...props }) {
  const inside = content => (Inner ? <Inner>{content}</Inner> : content);
  if (edit.active === field) {
    return <Tag {...props} data-card-field={field} data-card-active="">
      {inside(<CardTyping edit={edit} field={field} text={text || ''} />)}
    </Tag>;
  }
  if (text) return <Tag {...props} data-card-field={field}>{children}</Tag>;
  if (edit.hides(field)) return null;
  return <Tag {...props} data-card-field={field} data-card-invite="">{inside(`Add ${CARD_TEXTS[field].label}`)}</Tag>;
}
