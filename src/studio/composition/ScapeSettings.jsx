import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { compositionBentoSettings, setCompositionBentoSettings } from './compositionBento.js';
import { furthestFitting, succeeds } from './furthestFitting.js';
import { visibleCompositionInnerLines } from './compositionEditorDocument.js';
import { useInterfaceTheme } from '../../app/theme/interfaceTheme.js';
import { EditorSelectMenu } from '../editor/EditorWorkspaceControls.jsx';
import CommittedColourControls, { CommittedOpacityControl } from '../colour/CommittedColourControls.jsx';
import EditorToolbarPopover from '../editor/EditorToolbarPopover.jsx';
import { useEditorCells } from './EditorCellsContext.jsx';
import { ARTICLE_FONTS } from '../text/domain/article.js';
import { BENTO_FORMATS, bentoFormatOf, bentoFormatsFor } from './bentoFormats.js';
import { canvasColor, themeCanvasColor } from './scapeColors.js';
import { innerLineColor, isProfilePage } from './profilePage.js';
import { starterOutcome, startersFor } from './compositionStarters.js';
import { AlsoYou, PageColours } from './PageOwnerSettings.jsx';
import StarterSketch, { StarterMark } from './StarterSketch.jsx';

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
        const shown = preview?.(next) ?? next;
        active.current.value = shown;
        setDraft(shown);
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
function FormatField({ settings, change, formats }) {
  const name = format => `${format.label} ${format.ratio}`;
  const format = bentoFormatOf(settings, formats);
  return <FieldRow label="Format">
    <EditorSelectMenu flat compact palette="editor" className="workflow-tactile-control composition-bento-format"
      label="Format" value={format?.label || ''}
      options={[...(!format ? [{ label: 'Custom', value: '' }] : []), ...formats.map(item => ({ label: name(item), value: item.label }))]}
      onChange={value => {
        const chosen = BENTO_FORMATS.find(item => item.label === value);
        if (chosen) change({ width: chosen.width, height: chosen.height });
      }} />
  </FieldRow>;
}
// Spaces between and around the cells and their corners. `rest` is what a slider
// needs to show its value first and save it once.
function GapField({ settings, change, preview, ...rest }) {
  return <RangeField label="Between cells" numberLabel="Gap between cells (px)" max={256} commit {...rest}
    title="Space between cells. The cells refit, so 0 closes every seam."
    preview={gap => preview('gap', gap)} value={settings.gap} onChange={gap => change({ gap })} />;
}
function MarginField({ settings, change, preview, ...rest }) {
  return <RangeField label="Margin" numberLabel="Margin around the cells (px)" max={256} commit {...rest}
    title="Space around the cells. At 0 the published page runs edge to edge."
    preview={padding => preview('padding', padding)} value={settings.padding} onChange={padding => change({ padding })} />;
}
function RadiusField({ settings, change, preview, label, ...rest }) {
  return <RangeField label={label} numberLabel="Corner radius for all cells (px)" max={160} optional commit {...rest}
    title="Set the corner radius for all cells."
    preview={radius => preview('radius', radius)} value={settings.radius} onChange={radius => change({ radius })} />;
}

// The scape itself: what the Inspector shows when nothing is selected. Its
// size, its grid, the page around it and the templates; the Profile page and its
// folders have less to choose, for they lie on Inscape's own background.
export default function ScapeSettings({ composition, run, applyStarter, inFolder, arrangeFolder, blocked, previewSettings, cancelPreview, light }) {
  const element = useRef(null), { store } = useEditorCells();
  useLayoutEffect(() => cancelPreview, [cancelPreview]);
  // Clicking the Grid name asks for the light, also while this panel is already
  // open. Taking the request here keeps a later reopening quiet.
  useLayoutEffect(() => {
    if (!light.current) return;
    light.current = false;
    element.current.closest('.space-dock-pane')?.animate(
      [{ outline: '2px solid var(--editor-accent)', outlineOffset: '-2px' },
        { outline: '2px solid var(--editor-accent)', outlineOffset: '-2px', offset: .4 },
        { outline: '2px solid transparent', outlineOffset: '-2px' }],
      { duration: 1100, easing: 'ease-out' });
  });
  const [error, setError] = useState('');
  const save = change => {
    try { change(); setError(''); } catch (failure) { setError(failure.message); }
  };
  const profilePage = isProfilePage(store.getCompositionId());
  // A page without works begins with a template; later one is rarely needed.
  const startsEmpty = profilePage && !composition.imageModules.length && !composition.texts.length
    && !composition.cells.some(cell => cell.content);
  const templates = <Templates {...{ composition, blocked, applyStarter, profilePage }} />;
  return <div ref={element} className="composition-bento-settings scape-settings" data-workflow-material="tactile" data-workflow-finish="flat" data-workflow-palette="editor">
    {startsEmpty && templates}
    {profilePage && <PageColours {...{ store, save }} disabled={blocked} />}
    {error && <p role="alert">{error}</p>}
    <ScapeLayout {...{ composition, run, blocked, previewSettings, cancelPreview }} />
    {inFolder ? <FolderLayout {...{ blocked, arrangeFolder }} /> : !startsEmpty && templates}
    {profilePage && <AlsoYou store={store} disabled={blocked} />}
  </div>;
}
function ScapeLayout({ composition, run, blocked, previewSettings, cancelPreview }) {
  const grid = composition.cells.length > 0;
  const { mode } = useInterfaceTheme(), settings = compositionBentoSettings(composition);
  const { store, previewAppearance, onProfile } = useEditorCells();
  const [error, setError] = useState('');
  const change = update => {
    try { run('settings', [update]); setError(''); return true; }
    catch (failure) { setError(failure.message); return false; }
  };
  const colorPatch = (key, patch) => ({ ...('color' in patch ? { [key]: patch.color } : {}),
    ...('opacity' in patch ? { frameOpacity: patch.opacity } : {}) });
  const showInnerLines = visible => {
    const { hidden: _hidden, ...outline } = settings.innerLines ?? { width: 1, color: innerLineColor(mode), opacity: 1 };
    change({ innerLines: visible ? outline : { ...outline, hidden: true } });
  };
  const preview = (key, value) => {
    setError('');
    if (!Number.isFinite(value) || value < 0 || value > (['gap', 'padding'].includes(key) ? 256 : 160)) {
      if (key === 'frameRadius') previewAppearance(null); else cancelPreview();
      return;
    }
    if (key === 'frameRadius') { previewAppearance({ frameRadius: value }); return; }
    // When the works in the cells cannot get any smaller (or larger), the
    // slider stops at the last value that fits instead of snapping back.
    const fits = succeeds(candidate => setCompositionBentoSettings(composition, { [key]: candidate }));
    const fitting = Number.isFinite(settings[key]) ? furthestFitting(settings[key], value, fits) : value;
    if (fitting !== value) setError(`Stops at ${fitting} px, so every work still fits its cell.`);
    try { previewSettings({ [key]: fitting }); } catch (failure) { cancelPreview(); setError(failure.message); }
    return fitting;
  };
  const formats = bentoFormatsFor(store.getCompositionId());
  const sliders = { settings, change, preview, getVersion: store.getGeneration, disabled: blocked };
  if (onProfile) return <>
    <fieldset disabled={blocked}><legend>Page</legend>
      <FontField {...{ settings, change }} />
      {formats.length > 1 && <FormatField {...{ settings, change, formats }} />}
      {grid && <>
        <GapField {...sliders} />
        {formats.length > 1 && <MarginField {...sliders} />}
        <RadiusField {...sliders} label="Radius" />
        <EarlierLook {...{ settings, change }} margin={formats.length === 1 && settings.padding > 0} />
      </>}
    </fieldset>
    {error && <p role="alert">{error}</p>}
  </>;
  return <>
      <fieldset disabled={blocked}><legend>Size</legend>
        <FormatField {...{ settings, change, formats }} />
        {grid ? <><GapField {...sliders} /><MarginField {...sliders} /></> : <FieldRow label="Size">
          <Field label="Width (px)" prefix="W" min={320} max={16384} commit value={settings.width} onChange={width => change({ width })} />
          <Field label="Height (px)" prefix="H" min={320} max={16384} commit value={settings.height} onChange={height => change({ height })} />
        </FieldRow>}
      </fieldset>
      {grid && <fieldset disabled={blocked}><legend>Grid</legend>
        <RadiusField {...sliders} label="Cell radius" />
        <RangeField label="Grid radius" numberLabel="Grid corner radius (px)" max={160} commit value={settings.frameRadius}
          getVersion={store.getGeneration} disabled={blocked} preview={frameRadius => preview('frameRadius', frameRadius)}
          title="Round the outer corners of the grid, apart from the cell corners." onChange={frameRadius => change({ frameRadius })} />
        <div className="composition-bento-checks">
          <label className="composition-bento-check"><input type="checkbox" checked={settings.showFrame}
            onChange={event => change({ showFrame: event.target.checked })} />Show grid outline</label>
          <label className="composition-bento-check"><input type="checkbox" checked={Boolean(visibleCompositionInnerLines(settings.innerLines))}
            onChange={event => showInnerLines(event.target.checked)} />Show inner lines</label>
        </div>
        <fieldset aria-label="Grid colors">
          {[
            ['frameColor', 'Grid outline', mode === 'light' ? '#abaca9' : '#4c4c4b'],
          ].map(([key, label, fallback]) => {
            const color = settings[key] || fallback, opacity = settings.frameOpacity;
            const hex = color.slice(1).toUpperCase(), percent = `${Math.round(opacity * 100)}%`;
            const controls = { color, disabled: blocked, scopeKey: `composition:${key}`, getVersion: store.getGeneration,
              onPreview: patch => previewAppearance(patch ? colorPatch(key, patch) : null),
              onChange: patch => change(colorPatch(key, patch)) };
            return <FieldRow key={key} label={label}>
              <EditorToolbarPopover label={`${label} color ${hex} ${percent}`} className="composition-bento-color"
                disabled={blocked}
                trigger={<><span className="space-inspector-swatch" style={{ backgroundColor: color, opacity }} aria-hidden="true" />
                  <span>{hex}</span> <span>{percent}</span></>}>
                <strong>{label}</strong><CommittedColourControls {...controls} variant="inspector" />
                <CommittedOpacityControl {...controls} opacity={opacity} label={`${label} opacity`} />
                {settings[key] && <Control aria-label={`Reset ${label.toLowerCase()} to theme`} onClick={() => change({ [key]: null })}>Use theme color</Control>}
              </EditorToolbarPopover>
            </FieldRow>;
          })}
        </fieldset>
      </fieldset>}
      <PageStyle {...{ settings, change, blocked }} />
      {error && <p role="alert">{error}</p>}
  </>;
}
// What a page got from settings the Profile page no longer has, or from a template:
// it stays as it is, with one way to take it off.
function EarlierLook({ settings, change, margin }) {
  const { showFrame, frameRadius, innerLines } = settings;
  const kept = [margin && 'a margin around the cells', showFrame && 'an outline', visibleCompositionInnerLines(innerLines) && 'lines between the cells',
    frameRadius > 0 && 'round outer corners'].filter(Boolean);
  if (!kept.length) return null;
  const clear = () => change({ ...(margin && { padding: 0 }), showFrame: false, frameRadius: 0,
    ...(innerLines && { innerLines: { ...innerLines, hidden: true } }) });
  return <>
    <p>This page has {new Intl.ListFormat('en').format(kept)}.</p>
    <Control onClick={clear}>Remove</Control>
  </>;
}
function FontField({ settings, change }) {
  const fonts = [{ label: 'Inscape', value: '' }, ...ARTICLE_FONTS.map(font => ({ label: font.label, value: font.id }))];
  return <FieldRow label="Font">
    <EditorSelectMenu flat compact palette="editor" className="workflow-tactile-control" label="Heading font"
      value={settings.font || ''} options={fonts} onChange={font => change({ font: font || null })} />
  </FieldRow>;
}
// The maker's own canvas: its colour, its grain and the font of its headings.
function PageStyle({ settings, change, blocked }) {
  const { mode } = useInterfaceTheme(), { store, previewAppearance } = useEditorCells();
  const chosen = canvasColor(settings), color = chosen || themeCanvasColor(mode), hex = color.slice(1).toUpperCase();
  const paint = backgroundColor => ({ backgroundColor, bentoColor: null });
  const controls = { color, disabled: blocked, scopeKey: 'composition:backgroundColor', getVersion: store.getGeneration,
    onPreview: patch => previewAppearance(patch?.color ? paint(patch.color) : null),
    onChange: patch => { if (patch.color) change(paint(patch.color)); } };
  const textures = [{ label: 'None', value: '' }, { label: 'Film grain', value: 'film' }, { label: 'Concrete', value: 'concrete' }];
  return <fieldset disabled={blocked}><legend>Page</legend>
    <FieldRow label="Canvas color">
      <EditorToolbarPopover label={`Canvas color ${hex}`} className="composition-bento-color" disabled={blocked}
        trigger={<><span className="space-inspector-swatch" style={{ backgroundColor: color }} aria-hidden="true" />
          <span>{hex}</span></>}>
        <strong>Canvas color</strong><CommittedColourControls {...controls} variant="inspector" />
        {chosen && <Control onClick={() => change(paint(null))}>Use theme color</Control>}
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
    <FontField {...{ settings, change }} />
  </fieldset>;
}
// A folder has one layout to go back to: its card, a large first work and the rest.
function FolderLayout({ blocked, arrangeFolder }) {
  const [error, setError] = useState('');
  const arrange = () => {
    try { arrangeFolder(); setError(''); } catch (failure) { setError(failure.message); }
  };
  return <fieldset disabled={blocked}><legend>Layout</legend>
    <p className="composition-bento-starter-note">Your card on the left, the first work large, the others beside it. Your works, texts, links and scapes move along.</p>
    <Control onClick={arrange}>Arrange the folder again</Control>
    {error && <p role="alert">{error}</p>}
  </fieldset>;
}
// Templates replace the layout. The works already placed move along.
function Templates({ composition, profilePage, blocked, applyStarter }) {
  const [error, setError] = useState(''), [starterId, setStarterId] = useState(null);
  const starters = startersFor(profilePage), starter = starters.find(item => item.id === starterId);
  // The button to use it stands under the templates, often below the edge of the panel.
  const use = useRef(null);
  useLayoutEffect(() => { use.current?.scrollIntoView({ block: 'nearest' }); }, [starterId]);
  const outcome = useMemo(() => starterId && starterOutcome(composition, starterId), [composition, starterId]);
  return <form onSubmit={event => {
    event.preventDefault();
    try { applyStarter(starter.id); setStarterId(null); setError(''); }
    catch (failure) { setError(failure.message); }
  }}>
    <fieldset disabled={blocked}><legend>Templates</legend>
      <div className="composition-bento-starters">{starters.map(item => <button key={item.id} type="button"
        className="workflow-tactile-control" aria-pressed={item.id === starterId} title={item.description}
        onClick={() => { setStarterId(item.id === starterId ? null : item.id); setError(''); }}>
        <StarterSketch starter={item} /><span>{item.label}</span><StarterMark starter={item} /></button>)}</div>
      {starter && <div ref={use} className="composition-bento-starter-use">
        <p className="composition-bento-starter-note">{starter.description} {composition.cells.length && !outcome.reason
          ? 'It replaces the current layout and its cell colors; your works, texts, links and scapes move along.' : ''}</p>
        {outcome.behind > 0 && <p role="status"><strong>{outcome.behind === 1 ? '1 of them gets no cell of its own.' : `${outcome.behind} of them get no cell of their own.`}</strong> {
          outcome.behind === 1 ? 'It ends' : 'They end'} up behind another one, on a slide visitors swipe to.</p>}
        {(error || outcome.reason) && <p role="alert">{error || outcome.reason}</p>}
        <Control type="submit" data-primary disabled={Boolean(outcome.reason)}>Use “{starter.label}”</Control>
      </div>}
    </fieldset>
  </form>;
}
