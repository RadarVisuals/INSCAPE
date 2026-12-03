import { forwardRef } from 'react';
import './spaceWindowChrome.css';
import './workflowTactile.css';
import './workflowFlat.css';
import './spaceToolChrome.css';

const EditorDetachedWindow = forwardRef(function EditorDetachedWindow({
  ariaLabel,
  viewId,
  active,
  spacePan = false,
  as: Element = 'aside',
  children,
  background,
  compactContent,
  chrome,
  className = '',
  controls,
  headerRef,
  renderChrome,
  headerPointerProps,
  objectToolbar = false,
  contentPointerProps,
  resizeHandles,
  style,
  surfaceClassName = '',
  title,
  titleContent,
}, ref) {
  const rootClassName = `system-workflow__detached-window${className ? ` ${className}` : ''}`;
  const contentClassName = `system-workflow__detached-window-surface${surfaceClassName ? ` ${surfaceClassName}` : ''}`;
  const header = <header ref={headerRef} style={compactContent ? { display: 'none' } : undefined}
    className={`system-workflow__detached-window-titlebar${objectToolbar ? ' editor-object-toolbar space-tool-controls' : ''}`}
    data-workflow-material={objectToolbar ? 'tactile' : undefined} data-workflow-finish={objectToolbar ? 'flat' : undefined}
    data-workflow-palette={objectToolbar ? 'editor' : undefined} {...headerPointerProps}>
    {titleContent ?? <strong title={title}>{title}</strong>}
    <span className="system-workflow__detached-window-controls">{controls}</span>
  </header>;
  return <Element aria-label={ariaLabel} className={rootClassName} data-workflow-material={['tactile', 'flat'].includes(chrome) ? 'tactile' : undefined} data-workflow-finish={chrome === 'flat' ? 'flat' : undefined} data-window-active={active || undefined} data-space-pan={spacePan || undefined} data-space-view-id={viewId} data-window-chrome={chrome}  data-detached-window data-floating ref={ref} style={style}>
    {background}
    {renderChrome ? renderChrome(header, resizeHandles) : header}
    <div style={compactContent ? { display: 'none' } : undefined} className={contentClassName} {...contentPointerProps}>{children}</div>
    {compactContent}
    {!renderChrome && resizeHandles}
  </Element>;
});

export default EditorDetachedWindow;
