import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export default function EditorToolbarPopover({ label, trigger, triggerRef, className = '', panelClassName = '', keepMounted = false, disabled, onClose, children }) {
  const id = useId(), panel = useRef(null), [open, setOpen] = useState(false);
  const closed = useRef(onClose);
  closed.current = onClose;
  useEffect(() => {
    const node = panel.current;
    const toggle = event => {
      if (event.newState === 'closed') closed.current?.();
      setOpen(event.newState === 'open');
    };
    node.addEventListener('toggle', toggle);
    return () => node.removeEventListener('toggle', toggle);
  }, []);
  // Gesture fields unmount on dismissal. Temporary preview width retains its range.
  return <>
    <button ref={triggerRef} type="button" className={`editor-object-toolbar-button ${className}`} disabled={disabled} popovertarget={id}
      aria-label={label} title={label} aria-expanded={open} aria-haspopup="dialog">{trigger}</button>
    {createPortal(<div id={id} ref={panel} popover="auto" role="dialog" tabIndex={-1} aria-label={label}
      className={`editor-toolbar-popover space-editor-panel ${panelClassName}`} data-space-selection-tools data-studio-overlay
      data-workflow-material="tactile" data-workflow-finish="flat" data-workflow-palette="editor"
      onPointerDown={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>
      {(open || keepMounted) && !disabled && children}
    </div>, document.body)}
  </>;
}
