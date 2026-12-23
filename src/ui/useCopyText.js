import { useEffect, useRef, useState } from 'react';

// Copies a text. Where the browser refuses, `field` is a ref for an input that
// shows the text, selected, to copy by hand.
export default function useCopyText(text) {
  const [state, setState] = useState('idle');
  const field = useRef(null);
  useEffect(() => setState('idle'), [text]);
  useEffect(() => {
    if (state !== 'refused') return;
    field.current?.focus();
    field.current?.select();
  }, [state]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
    } catch {
      setState('refused');
    }
  };
  return { copy, field, copied: state === 'copied', refused: state === 'refused' };
}
