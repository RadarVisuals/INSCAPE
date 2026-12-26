import { useLayoutEffect, useRef } from 'react';

// A modal dialog that only its owner closes. A browser lets a page refuse Escape
// once and closes the dialog on the next press, so then it opens again.
export default function useHeldDialog() {
  const dialog = useRef(null);
  useLayoutEffect(() => {
    const node = dialog.current;
    const refuse = event => event.preventDefault();
    const reopen = () => {
      if (node.open) return;
      node.dataset.reopened = '';
      node.showModal();
    };
    node.addEventListener('cancel', refuse);
    node.addEventListener('close', reopen);
    node.showModal();
    return () => {
      node.removeEventListener('cancel', refuse);
      node.removeEventListener('close', reopen);
      node.close();
    };
  }, []);
  return dialog;
}
