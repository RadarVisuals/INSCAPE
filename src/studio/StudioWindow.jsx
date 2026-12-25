import { X } from 'lucide-react';
import './studioWindow.css';

// One window for Studio's own tasks: Publish, Settings, Activity and Backup.
// It carries the Studio overview's look; its caller owns position and state.
export default function StudioWindow({
  as: Element = 'aside',
  title,
  onClose,
  closeLabel = `Close ${title}`,
  closeDisabled,
  className = '',
  children,
  panelRef,
  ...props
}) {
  return (
    <Element ref={panelRef} aria-label={title} {...props} className={`studio-window studio__motion-panel ${className}`}>
      <header className="studio-window-header">
        <h2>{title}</h2>
        <button
          type="button"
          className="studio-window-close"
          aria-label={closeLabel}
          title={closeLabel}
          disabled={closeDisabled}
          onClick={onClose}
        >
          <X aria-hidden="true" />
        </button>
      </header>
      {children}
    </Element>
  );
}
