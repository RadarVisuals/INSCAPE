import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import ToolPanel from '../editor/SpaceToolPanel.jsx';
import { applyCompositionLayout, compositionLayoutCountRange, COMPOSITION_LAYOUT_DEFAULTS } from './compositionLayoutGenerator.js';
import { compositionBentoSettings } from './compositionBento.js';
import { compositionModuleWindow, visibleCompositionInnerLines } from './compositionEditorDocument.js';
import { useInterfaceTheme } from '../../app/theme/interfaceTheme.js';
import { EditorSelectMenu } from '../editor/EditorWorkspaceControls.jsx';
import CommittedColourControls, { CommittedOpacityControl } from '../colour/CommittedColourControls.jsx';
import EditorToolbarPopover from '../editor/EditorToolbarPopover.jsx';
import { useEditorCells } from './EditorCellsContext.jsx';
import { ARTICLE_FONTS } from '../text/domain/article.js';
import { COMPOSITION_STARTERS, applyCompositionStarter, starterLayout } from './compositionStarters.js';

// A small picture of a ready-made start: its page colour and its tiles.
function StarterSketch({ starter }) {
  const { rectangles } = starterLayout(starter);
  return <svg aria-hidden="true" viewBox={`0 0 ${starter.width} ${starter.height}`}>
    <rect width={starter.width} height={starter.height} fill={starter.page.backgroundColor} />
    {rectangles.map((r, index) => {
      const [, , , , role, , color] = starter.cells[index];
      const fill = role === 'card' ? '#8a8a8a' : role === 'empty' ? 'none' : color;
      return <rect key={index} x={r.left} y={r.top} width={r.width} height={r.height} rx={starter.radius} fill={fill}
        stroke={role === 'empty' ? '#8a8a8a' : 'none'} strokeWidth={6} strokeDasharray={role === 'empty' ? '24 18' : undefined} />;
    })}
  </svg>;
}

const Control = props => <button className="workflow-tactile-control" type="button" {...props} />;
const Field = ({ label, prefix, value, onChange, min, max, placeholder, optional = false, title, commit = false, preview }) => {
  const shown = value === null || Number.isNaN(value) ? '' : value;
  return <label className="composition-bento-field" title={title}>
    {prefix && <span aria-hidden="true">{prefix}</span>}<input key={commit ? shown : undefined} aria-label={label} type="number" min={min} max={max} step="1" required={!optional}
    placeholder={placeholder} {...(commit ? { defaultValue: shown } : { value: shown })}
    onChange={event => { const next = optional && event.target.value === '' ? null : event.target.valueAsNumber;
      if (commit) preview?.(next); else onChange(next);
    }}
    onBlur={event => {
      if (!commit) return;
      const input = event.currentTarget, next = input.valueAsNumber;
      if ((optional && input.value === '') || next === value) { preview?.(null); input.value = shown; return; }
      if (onChange(next) === false) input.value = shown;
    }}
    onKeyDown={event => {
      if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); event.currentTarget.blur(); }
      if (commit && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); event.currentTarget.value = shown; preview?.(null); }
    }} /></label>;
};
const FieldRow = ({ label, children }) => <div className="composition-bento-row"><span>{label}</span><div>{children}</div></div>;
const RANGE_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'];
// Keep numeric precision while a slider gesture previews once and commits once.
function RangeField({ label, numberLabel, value, max, commit = false, preview, onChange, getVersion, disabled, optional, title }) {
  const [draft, setDraft] = useState(null), active = useRef(null), cancelled = useRef(false);
  const version = getVersion?.();
  const finish = abandon => {
    const gesture = active.current;
    if (!gesture) return;
    active.current = null; cancelled.current = abandon; setDraft(null); preview?.(null);
    if (!abandon && !disabled && getVersion?.() === gesture.version && gesture.value !== value) onChange(gesture.value);
  };
  const begin = () => {
    cancelled.current = false;
    if (commit && !disabled && !active.current) active.current = { version: getVersion?.(), value, cancel: () => finish(true) };
  };
  useEffect(() => { active.current?.cancel(); }, [version, disabled]);
  useEffect(() => {
    const cancel = () => active.current?.cancel(), visibility = () => { if (document.hidden) cancel(); };
    window.addEventListener('blur', cancel); document.addEventListener('visibilitychange', visibility);
    return () => { cancel(); window.removeEventListener('blur', cancel); document.removeEventListener('visibilitychange', visibility); };
  }, []);
  return <FieldRow label={label}><div className="composition-bento-range">
    <input type="range" aria-label={label} aria-valuetext={value === null && draft === null ? 'Per cell' : undefined}
      min={0} max={max} step={1} value={draft ?? value ?? 0} disabled={disabled}
      onPointerDown={event => { if (event.button !== 0) return; event.currentTarget.focus({ preventScroll: true }); begin(); event.currentTarget.setPointerCapture(event.pointerId); }}
      onChange={event => {
        if (disabled || cancelled.current) return;
        const next = Number(event.target.value);
        if (!commit || !active.current) { onChange(next); return; }
        if (getVersion?.() !== active.current.version) { finish(true); return; }
        active.current.value = next; setDraft(next); preview?.(next);
      }}
      onPointerUp={() => finish(false)} onPointerCancel={() => finish(true)} onLostPointerCapture={() => finish(true)} onBlur={() => finish(true)}
      onKeyDown={event => {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); finish(true); }
        else if (RANGE_KEYS.includes(event.key) && !event.repeat) begin();
      }} onKeyUp={event => { if (RANGE_KEYS.includes(event.key)) finish(false); }} />
    <Field label={numberLabel} min={0} max={max} commit={commit} value={draft ?? value} optional={optional} placeholder={optional ? 'Per cell' : undefined}
      title={title} preview={preview} onChange={onChange} />
  </div></FieldRow>;
}
const FORMATS = [['Landscape', 1440, 900], ['Square', 1080, 1080], ['Portrait', 900, 1440]];
function GeometryFields({ settings, change, commit = false, preview, getVersion, disabled }) {
  const format = FORMATS.find(([_, width, height]) => settings.width === width && settings.height === height)?.[0] || '';
  return <>
    <FieldRow label="Format"><EditorSelectMenu flat compact palette="editor" className="workflow-tactile-control composition-bento-format" label="Format" value={format}
      options={[...(!format ? [{ label: 'Custom', value: '' }] : []), ...FORMATS.map(([label]) => ({ label, value: label }))]}
      onChange={value => { const preset = FORMATS.find(([label]) => label === value); if (preset) change({ width: preset[1], height: preset[2] }); }} /></FieldRow>
    <FieldRow label="Size">
      <Field label="Width (px)" prefix="W" min={320} max={16384} commit={commit} value={settings.width} onChange={width => change({ width })} />
      <Field label="Height (px)" prefix="H" min={320} max={16384} commit={commit} value={settings.height} onChange={height => change({ height })} />
    </FieldRow>
    <RangeField label="Between cells" numberLabel="Gap between cells (px)" title={commit ? "Space between cells. The cells refit, so 0 closes every seam." : undefined} max={256} {...{ commit, getVersion, disabled }}
      preview={preview && (gap => preview('gap', gap))} value={settings.gap} onChange={gap => change({ gap })} />
    <RangeField label="Margin" numberLabel="Margin around the cells (px)" title={commit ? "Space around the cells. At 0 the published page runs edge to edge." : undefined} max={256} {...{ commit, getVersion, disabled }}
      preview={preview && (padding => preview('padding', padding))} value={settings.padding} onChange={padding => change({ padding })} />
  </>;
}

export default function CompositionBentoPanel({ composition, onClose, run, generate, applyStarter, blocked, navigationTop, previewSettings, cancelPreview }) {
  const panel = useRef(null), empty = !composition.cells.length;
  const [mode, setMode] = useState(empty ? 'new' : 'current');
  const [firstSeed] = useState(() => Math.floor(Math.random() * 4294967296));
  const [variant, setVariant] = useState(0);
  // The proposal survives changes to the current grid. It is revalidated against
  // the latest contents below; only Generate can turn it into authored state.
  const [proposalSettings, setProposalSettings] = useState(() => {
    if (empty) return COMPOSITION_LAYOUT_DEFAULTS;
    const { count, width, height, gap, padding, radius } = compositionBentoSettings(composition);
    let columns = Math.min(4, Math.ceil(Math.sqrt(count)));
    while (count % columns) columns--;
    return { width, height, gap, padding, columns, rows: count / columns, radius: radius ?? 0 };
  });
  useLayoutEffect(() => cancelPreview, [cancelPreview]);
  useLayoutEffect(() => {
    const returnFocus = document.activeElement;
    panel.current?.querySelector('input')?.focus({ preventScroll: true });
    return () => { if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true }); };
  }, []);
  const [frame, setFrame] = useState(() => ({ left: innerWidth - 340, top: navigationTop + 16, width: 324, height: 1 }));
  return <ToolPanel title="Bento" label="Bento settings" closeLabel="Close Bento" chrome="flat"
    frame={frame} onFrameChange={setFrame} onClose={onClose} navigationTop={navigationTop}
    minimumWidth={290} fitContentHeight className="composition-bento-panel space-tool-controls"
    role="dialog" panelRef={panel} data-workflow-material="tactile" data-workflow-finish="flat" data-workflow-palette="editor" data-space-selection-tools data-studio-overlay
    onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose(); } }}>
    <div className="composition-bento-modes" role="group" aria-label="Bento task">
      <Control disabled={empty} aria-pressed={mode === 'current'} onClick={() => { cancelPreview(); setMode('current'); }}>Current grid</Control>
      <Control aria-pressed={mode === 'new'} onClick={() => { cancelPreview(); setMode('new'); }}>New layout</Control>
    </div>
    {mode === 'current' && !empty ? <CurrentGrid {...{ composition, run, blocked, previewSettings, cancelPreview }} />
      : <NewLayout {...{ composition, blocked, variant, setVariant, generate, applyStarter }} settings={proposalSettings} setSettings={setProposalSettings} seed={(firstSeed + variant) >>> 0} />}
  </ToolPanel>;
}
function CurrentGrid({ composition, run, blocked, previewSettings, cancelPreview }) {
  const { mode } = useInterfaceTheme(), settings = compositionBentoSettings(composition);
  const { store, previewAppearance } = useEditorCells();
  const [error, setError] = useState('');
  const change = update => {
    try { run('settings', [update]); setError(''); return true; }
    catch (failure) { setError(failure.message); return false; }
  };
  const colorPatch = (key, patch) => ({ ...('color' in patch ? { [key]: patch.color } : {}),
    ...('opacity' in patch ? { [key === 'surface' ? 'surfaceOpacity' : 'frameOpacity']: patch.opacity } : {}) });
  const showInnerLines = visible => {
    const { hidden: _hidden, ...outline } = settings.innerLines ?? { width: 1, color: mode === 'light' ? '#171717' : '#ebece7', opacity: 1 };
    change({ innerLines: visible ? outline : { ...outline, hidden: true } });
  };
  const preview = (key, value) => {
    setError('');
    if (!Number.isFinite(value) || value < 0 || value > (['gap', 'padding'].includes(key) ? 256 : 160)) {
      if (key === 'frameRadius') previewAppearance(null); else cancelPreview();
      return;
    }
    if (key === 'frameRadius') { previewAppearance({ frameRadius: value }); return; }
    try { previewSettings({ [key]: value }); } catch (failure) { cancelPreview(); setError(failure.message); }
  };
  return <div className="composition-bento-settings">
    <div className="composition-bento-scroll">
      <fieldset disabled={blocked}><legend>Whole Bento</legend>
        <GeometryFields {...{ settings, change, preview }} commit getVersion={store.getGeneration} disabled={blocked} />
        <RangeField label="Cell radius" numberLabel="Corner radius for all cells (px)" max={160} optional commit value={settings.radius}
          getVersion={store.getGeneration} disabled={blocked} preview={radius => preview('radius', radius)}
          title="Set the corner radius for all cells." onChange={radius => change({ radius })} />
        <RangeField label="Bento radius" numberLabel="Bento corner radius (px)" max={160} commit value={settings.frameRadius}
          getVersion={store.getGeneration} disabled={blocked} preview={frameRadius => preview('frameRadius', frameRadius)}
          title="Round the outer corners of the bento, apart from the cell corners." onChange={frameRadius => change({ frameRadius })} />
        <div className="composition-bento-checks">
          <label className="composition-bento-check" title="The colour field behind the cells. Off lets the page colour show through."><input type="checkbox" checked={settings.surfaceOpacity > 0}
            onChange={event => change({ surfaceOpacity: event.target.checked ? 1 : 0 })} />Show bento background</label>
          <label className="composition-bento-check"><input type="checkbox" checked={settings.showFrame}
            onChange={event => change({ showFrame: event.target.checked })} />Show bento outline</label>
          <label className="composition-bento-check"><input type="checkbox" checked={Boolean(visibleCompositionInnerLines(settings.innerLines))}
            onChange={event => showInnerLines(event.target.checked)} />Show inner lines</label>
        </div>
        <fieldset aria-label="Bento colors">
          {[
            ['frameColor', 'Bento outline', mode === 'light' ? '#abaca9' : '#4c4c4b'],
            ['surface', 'Bento background', mode === 'light' ? '#dedbd3' : '#171717'],
          ].map(([key, label, fallback]) => {
            const color = settings[key] || fallback, opacity = key === 'surface' ? settings.surfaceOpacity : settings.frameOpacity;
            const controls = { color, disabled: blocked, scopeKey: `composition:${key}`, getVersion: store.getGeneration,
              onPreview: patch => previewAppearance(patch ? colorPatch(key, patch) : null),
              onChange: patch => change(colorPatch(key, patch)) };
            return <FieldRow key={key} label={label}>
              <EditorToolbarPopover label={`${label} color`} className="composition-bento-color" disabled={blocked}
                trigger={<><span className="space-inspector-swatch" style={{ backgroundColor: color, opacity }} aria-hidden="true" />
                  <span>{color.slice(1).toUpperCase()}</span><span>{Math.round(opacity * 100)}%</span></>}>
                <strong>{label}</strong><CommittedColourControls {...controls} variant="inspector" />
                <CommittedOpacityControl {...controls} opacity={opacity} label={`${label} opacity`} />
                {settings[key] && <Control aria-label={`Reset ${label.toLowerCase()} to theme`} onClick={() => change({ [key]: null })}>Use theme color</Control>}
              </EditorToolbarPopover>
            </FieldRow>;
          })}
        </fieldset>
      </fieldset>
      <PageStyle {...{ settings, change, blocked }} />
      {error && <p role="alert">{error}</p>}
    </div>
  </div>;
}
// The maker's own page: the colour around the bento and the font of headings.
function PageStyle({ settings, change, blocked }) {
  const { mode } = useInterfaceTheme(), { store, previewAppearance } = useEditorCells();
  const color = settings.backgroundColor || (mode === 'light' ? '#dedbd3' : '#171717');
  const controls = { color, disabled: blocked, scopeKey: 'composition:backgroundColor', getVersion: store.getGeneration,
    onPreview: patch => previewAppearance(patch?.color ? { backgroundColor: patch.color } : null),
    onChange: patch => { if (patch.color) change({ backgroundColor: patch.color }); } };
  const textures = [{ label: 'None', value: '' }, { label: 'Film grain', value: 'film' }, { label: 'Concrete', value: 'concrete' }];
  const fonts = [{ label: 'Inscape', value: '' }, ...ARTICLE_FONTS.map(font => ({ label: font.label, value: font.id }))];
  return <fieldset disabled={blocked}><legend>Page</legend>
    <FieldRow label="Colour">
      <EditorToolbarPopover label="Page colour" className="composition-bento-color" disabled={blocked}
        trigger={<><span className="space-inspector-swatch" style={{ backgroundColor: color }} aria-hidden="true" />
          <span>{color.slice(1).toUpperCase()}</span></>}>
        <strong>Page colour</strong><CommittedColourControls {...controls} variant="inspector" />
        {settings.backgroundColor && <Control onClick={() => change({ backgroundColor: null })}>Use theme color</Control>}
      </EditorToolbarPopover>
    </FieldRow>
    <FieldRow label="Texture">
      <EditorSelectMenu flat compact palette="editor" className="workflow-tactile-control" label="Page texture"
        value={settings.texture?.kind || ''} options={textures}
        onChange={kind => change({ texture: kind ? { kind, strength: settings.texture?.strength ?? 0.35 } : null })} />
    </FieldRow>
    {settings.texture && <FieldRow label="Strength">
      <input type="range" aria-label="Texture strength" min={2} max={100} defaultValue={Math.round(settings.texture.strength * 100)}
        key={settings.texture.strength} onChange={event => previewAppearance({ texture: { ...settings.texture, strength: Number(event.target.value) / 100 } })}
        onPointerUp={event => change({ texture: { ...settings.texture, strength: Number(event.currentTarget.value) / 100 } })}
        onKeyUp={event => change({ texture: { ...settings.texture, strength: Number(event.currentTarget.value) / 100 } })} />
    </FieldRow>}
    <FieldRow label="Font">
      <EditorSelectMenu flat compact palette="editor" className="workflow-tactile-control" label="Heading font"
        value={settings.font || ''} options={fonts} onChange={font => change({ font: font || null })} />
    </FieldRow>
  </fieldset>;
}
function NewLayout({ composition, settings, setSettings, seed, variant, setVariant, generate, applyStarter, blocked }) {
  const empty = !composition.cells.length, range = compositionLayoutCountRange(composition);
  const [error, setError] = useState(''), [starterId, setStarterId] = useState(null);
  const starter = COMPOSITION_STARTERS.find(item => item.id === starterId);
  const change = patch => { setSettings(current => ({ ...current, ...patch })); setError(''); };
  const proposal = useMemo(() => {
    try {
      // Validate the actual placement of existing content, not just empty tiles.
      const candidate = starter ? applyCompositionStarter(composition, starter.id) : applyCompositionLayout(composition, settings, seed);
      const area = candidate.canvas.area;
      return { cells: candidate.cells.map(cell => {
        const frame = compositionModuleWindow(candidate, cell.id);
        return { ...frame, left: frame.left - area.left, top: frame.top - area.top, radius: cell.radius };
      }) };
    } catch (failure) { return { error: failure.message }; }
  }, [composition, settings, seed, starter]);
  return <form className="composition-bento-settings" onSubmit={event => {
    event.preventDefault();
    try {
      if (starter) applyStarter(starter.id); else generate(settings, seed);
      setError('');
    } catch (failure) { setError(failure.message); }
  }}>
    <div className="composition-bento-scroll">
      <fieldset disabled={blocked}><legend>Start from</legend>
        <div className="composition-bento-starters">{COMPOSITION_STARTERS.map(item => <button key={item.id} type="button"
          className="workflow-tactile-control" aria-pressed={item.id === starterId} title={item.description}
          onClick={() => { setStarterId(item.id === starterId ? null : item.id); setError(''); }}>
          <StarterSketch starter={item} /><span>{item.label}</span></button>)}</div>
        {starter && <p className="composition-bento-starter-note">{starter.description} Your page colour and font change with it.</p>}
      </fieldset>
      <fieldset disabled={blocked} aria-label="New layout" hidden={Boolean(starter)}>
        <legend>Or generate</legend>
        <FieldRow label="Cells">
          <Field label="Columns" prefix="Cols" min={1} max={range.max} value={settings.columns} onChange={columns => change({ columns })} />
          <Field label="Rows" prefix="Rows" min={1} max={range.max} value={settings.rows} onChange={rows => change({ rows })} />
        </FieldRow>
        <GeometryFields {...{ settings, change }} disabled={blocked} />
        {proposal.cells && !starter && <svg className="composition-bento-preview" role="img" aria-label={`${settings.columns} columns, ${settings.rows} rows preview`} viewBox={`0 0 ${settings.width} ${settings.height}`}>
          {proposal.cells.map((r, index) => <rect key={index} x={r.left} y={r.top} width={r.width} height={r.height} rx={r.radius} />)}
        </svg>}
        <div className="composition-bento-fields">
          <Control disabled={variant === 0} onClick={() => setVariant(value => value - 1)}>Previous layout</Control>
          <Control onClick={() => setVariant(value => value + 1)}>Another layout</Control>
        </div>
      </fieldset>
      <footer className="composition-bento-footer">
        {(error || proposal.error) && <p role="alert">{error || proposal.error}</p>}
        <Control type="submit" data-primary disabled={blocked || !proposal.cells}>
          {starter ? `Use ${starter.label}` : empty ? 'Create Bento' : 'Replace layout'}</Control>
      </footer>
    </div>
  </form>;
}
