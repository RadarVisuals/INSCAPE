import InterfaceThemeToggle from '../../app/theme/InterfaceThemeToggle.jsx';
import InterfacePaletteSelect from '../../app/theme/InterfacePaletteSelect.jsx';
import { useInterfaceTheme } from '../../app/theme/interfaceTheme.js';
import StudioWindow from '../StudioWindow.jsx';
import { spaceGridColorPreview } from './spacePreferences.js';
import './settings.css';

const GUIDE_STYLES = [['LINES', 'Lines'], ['DOTS', 'Dots'], ['NONE', 'None']];

function Switch({ checked, label, hint, onChange }) {
  return (
    <label className="studio-window-row">
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <input
        type="checkbox"
        className="studio-window-switch"
        checked={checked}
        onChange={event => onChange(event.target.checked)}
      />
    </label>
  );
}

function GuideSpacing({ value, onChange }) {
  return (
    <label className="studio-window-row">
      <span>Guide spacing (px)</span>
      <input
        key={value}
        aria-label="Guide spacing"
        type="number"
        min="8"
        max="512"
        step="any"
        defaultValue={value}
        onBlur={event => {
          const gridSpacing = event.target.valueAsNumber;
          const valid = Number.isFinite(gridSpacing) && gridSpacing >= 8 && gridSpacing <= 512;
          if (valid) onChange(gridSpacing);
          else event.target.value = value;
        }}
        onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
      />
    </label>
  );
}

function ElementGap({ gap, onChange }) {
  return (
    <>
      <label className="studio-window-row">
        <span>Space between elements (px)</span>
        <input
          aria-label="Space between elements"
          type="number"
          min={0}
          max={128}
          value={gap}
          onChange={event => {
            const moduleGap = event.target.valueAsNumber;
            if (Number.isFinite(moduleGap) && moduleGap >= 0 && moduleGap <= 128) onChange(moduleGap);
          }}
        />
      </label>
      <svg className="space-gap-preview" viewBox="0 0 320 64" role="img" aria-label={`${gap} pixel spacing between elements`}>
        <rect x={160 - gap / 2 - 64} y="5" width="64" height="30" rx="4" />
        <rect x={160 + gap / 2} y="5" width="64" height="30" rx="4" />
        <path d={`M${160 - gap / 2},40v8m0,-4h${gap}m0,-4v8`} />
        <text x="160" y="61">{gap === 0 ? 'Touching' : `${gap} px`}</text>
      </svg>
    </>
  );
}

function CanvasSettings({ preferences, onChange, canvasGuides }) {
  const { mode } = useInterfaceTheme();
  return (
    <section className="studio-window-section">
      <header>
        <h3>Canvas</h3>
        <p>Guides and snapping while you arrange a scape. Only on this device.</p>
      </header>
      <Switch
        checked={preferences.shortcutSnap}
        label="Snap to guides"
        hint="Hold Alt while dragging to skip it once."
        onChange={shortcutSnap => onChange({ shortcutSnap })}
      />
      {canvasGuides && <>
        <div className="studio-window-row">
          <span>Guides</span>
          <div className="studio-window-segments" role="group" aria-label="Guide style">
            {GUIDE_STYLES.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={preferences.gridMode === value}
                onClick={() => onChange({ gridMode: value })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="studio-window-row">
          <span>Guide colour</span>
          <span className="studio-settings-colour">
            <input
              aria-label="Guide colour"
              type="color"
              value={preferences.gridColor || spaceGridColorPreview(mode)}
              onChange={event => onChange({ gridColor: event.target.value })}
            />
            <button
              type="button"
              className="studio-window-button"
              disabled={!preferences.gridColor}
              onClick={() => onChange({ gridColor: null })}
            >
              Automatic
            </button>
          </span>
        </div>
        <GuideSpacing value={preferences.gridSpacing} onChange={gridSpacing => onChange({ gridSpacing })} />
        <Switch
          checked={preferences.edgeSnap}
          label="Snap to other elements"
          hint="Edges line up with the elements nearby."
          onChange={edgeSnap => onChange({ edgeSnap })}
        />
        <ElementGap gap={preferences.moduleGap} onChange={moduleGap => onChange({ moduleGap })} />
      </>}
    </section>
  );
}

export default function EditorSettings({ onClose, onSpacePreferencesChange, phase, spacePreferences, canvasGuides = true }) {
  const closing = phase === 'closing';
  return (
    <StudioWindow
      title="Settings"
      onClose={onClose}
      role="dialog"
      className="studio-settings"
      aria-hidden={closing || undefined}
      inert={closing ? '' : undefined}
    >
      <div className="studio-window-body">
        <section className="studio-window-section">
          <header>
            <h3>Appearance</h3>
            <p>How Inscape looks on this device.</p>
          </header>
          <div className="studio-window-row">
            <span>Theme</span>
            <InterfaceThemeToggle />
          </div>
          <InterfacePaletteSelect />
        </section>
        {spacePreferences && (
          <CanvasSettings
            preferences={spacePreferences}
            onChange={onSpacePreferencesChange}
            canvasGuides={canvasGuides}
          />
        )}
      </div>
    </StudioWindow>
  );
}
