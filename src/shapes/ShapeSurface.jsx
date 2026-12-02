import { useId } from 'react';
import { moduleGrainStyle } from '../systemWorkflow/domain/moduleSurfaceAppearance.js';
import './shapes.css';

// Appearance belongs to the Shape. Editor and Composition paint the same record.
export default function ShapeSurface({ record, children, radius = 0, hideOutline = false, hideGrain = false, continuousFill = false, paintScale = 1 }) {
  const pattern = useId().replaceAll(':', '');
  const kind = record.kind || 'rectangle';
  const vectorFill = continuousFill && kind === 'rectangle';
  const gridSpacing = record.grid?.spacing * paintScale;
  const borderRadius = radius ? `calc(${radius}px * var(--workbench-content-scale, 1))` : undefined;
  return <div className="shape-paint" style={{ ...(paintScale !== 1 && { '--workbench-content-scale': paintScale }), filter: record.blur ? `blur(calc(${record.blur}px * var(--workbench-content-scale, 1)))` : undefined }}>
    <div className="shape-fill" data-shape-kind={kind} style={{ backgroundColor: kind === 'grid' || vectorFill ? 'transparent' : record.color,
      color: record.color, opacity: record.opacity, borderRadius, ...moduleGrainStyle(record.grain),
      ...(record.grid ? { '--shape-grid-spacing': `${record.grid.spacing}px`, '--shape-grid-line': `${record.grid.lineWidth}px` } : {}),
      ...(record.texture ? { '--shape-noise-scale': record.texture.scale } : {}) }}>
      {vectorFill && <svg className="shape-rectangle-fill" aria-hidden="true" width="100%" height="100%">
        <rect width="100%" height="100%" fill="currentColor" style={{ rx: borderRadius, ry: borderRadius }} />
      </svg>}
      {children || (kind === 'grid' && <svg className="shape-grid-paint" aria-hidden="true" width="100%" height="100%">
        <defs><pattern id={pattern} width={gridSpacing} height={gridSpacing} patternUnits="userSpaceOnUse">
          <path d={`M0,${gridSpacing}V0H${gridSpacing}`} fill="none" stroke="currentColor" strokeWidth={record.grid.lineWidth * paintScale * 2} />
        </pattern></defs><rect width="100%" height="100%" fill={`url(#${pattern})`} />
      </svg>)}
      {!hideGrain && kind === 'rectangle' && record.grain > 0 && <span aria-hidden="true" className="module-surface-grain" />}
    </div>
    {!hideOutline && kind === 'rectangle' && record.outline?.width > 0 && <span className="shape-outline" aria-hidden="true" style={{ borderRadius,
      opacity: record.outline.opacity, boxShadow: `inset 0 0 0 calc(${record.outline.width}px * var(--workbench-content-scale, 1)) ${record.outline.color}` }} />}
  </div>;
}
