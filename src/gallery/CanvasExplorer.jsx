import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, ChevronLeft, ChevronRight, Play, Pause } from 'lucide-react';
import CompositionOverviewPreview from './CompositionOverviewPreview.jsx';
import CameraFraming from './CameraFraming.jsx';
import LiveArtwork from './LiveArtwork.jsx';
import WorkInformation from './WorkInformation.jsx';
import ArtworkJoystick from '../studio/composition/ArtworkJoystick.jsx';
import useCanvasViewport from './useCanvasViewport.js';
import useCameraTour from './useCameraTour.js';
import WorkNotes from './WorkNotes.jsx';
import useNoteEditor from './useNoteEditor.js';
import useTaps from './useTaps.js';
import useMediaQuery from '../ui/useMediaQuery.js';
import { canvasDestinations } from './canvasPresentationModel.js';
import { pressTravelled } from '../canvas/press.js';

// One work to look at, with its controls beneath it and its information
// beside it. A living work moves by itself; anything else you look around in.
export default function CanvasExplorer(props) {
  return props.entry.live ? <LivingWork {...props} /> : <StillWork {...props} />;
}

function LivingWork({ onReady, ...props }) {
  const host = useRef(null), touch = useMediaQuery('(pointer: coarse)');
  const [steer, setSteer] = useState(null);
  return <WorkRoom {...props} host={host} extra={touch && steer && <ArtworkJoystick onSteer={steer} />}>
    <div ref={host} className="composition-explorer-viewport" tabIndex={-1}>
      <LiveArtwork entry={props.entry} beside={props.panel === 'open'} onReady={controls => { setSteer(() => controls.steer); onReady(); }} />
    </div>
  </WorkRoom>;
}

function StillWork(props) {
  const { entry, memory, framing, panel, setDetail } = props, { model, name } = entry;
  const host = useRef(null), dots = useRef(null);
  const [hereId, setHereId] = useState(null);
  const destinations = useMemo(() => canvasDestinations(entry.draft).filter(item => item.view), [entry.draft]);
  const navigation = useCanvasViewport({ hostRef: host, area: model.area, items: model.items, destinations, memory, whole: Boolean(entry.artwork),
    onCamera: camera => dots.current?.follow(camera) });
  const { informationMoved, choose, cameraPointId } = navigation;
  const [phone, setPhone] = useState(false);
  const editor = useNoteEditor({ framing, host, area: model.area, navigation, phone }), closeNote = editor?.openId ? editor.close : null;
  const tour = useCameraTour({ host, navigation, destinations, tour: entry.draft.cameraPoints?.tour });
  const { stop: stopTour } = tour;
  // One step back from a camera point, or from a note, is the whole work; for
  // its maker, who is writing there, it only closes the note.
  const closer = !framing && Boolean(cameraPointId || hereId), latestClose = useRef(null); latestClose.current = closeNote;
  const writing = Boolean(closeNote);
  useLayoutEffect(() => {
    if (!closer && !writing) return undefined;
    setDetail({ toWhole: closer, leave: closer ? () => { stopTour(); choose(null); } : () => latestClose.current?.() });
    return () => setDetail(null);
  }, [setDetail, closer, writing, choose, stopTour]);
  useLayoutEffect(informationMoved, [informationMoved, panel === 'open']);
  const look = event => {
    const box = host.current.getBoundingClientRect();
    navigation.toggle({ x: event.clientX - box.left, y: event.clientY - box.top });
  };
  const alone = useTaps({ host, onWork: event => overWork(host.current, event), onDouble: look, single: !panel });
  // Two taps on a touch screen are counted by useTaps.
  const touched = useRef(false);
  const doubleClick = event => {
    if (!touched.current && !event.target.closest('a, button, summary') && overWork(host.current, event)) look(event);
  };
  const percentage = `${Math.round((navigation.camera?.scale || 0) * (entry.pixelScale || 1) * 100)}%`;
  const zoom = <div className="work-zoom">
    <button type="button" className="work-button" aria-label="Zoom out" title="Zoom out" onClick={() => navigation.zoom(.8)}><Minus aria-hidden="true" /></button>
    <button type="button" className="work-button work-zoom-fit" title="Whole work"
      aria-label={`Whole work, now ${percentage}`} onClick={() => navigation.choose(null)}>{percentage}</button>
    <button type="button" className="work-button" aria-label="Zoom in" title="Zoom in" onClick={() => navigation.zoom(1.25)}><Plus aria-hidden="true" /></button>
  </div>;
  // The whole work is the first point, drawn as a ring like the others.
  const point = (key, label, pressed, id) => <button key={key} type="button" className="work-button composition-camera-point" title={label} aria-label={label}
    aria-pressed={pressed} onClick={() => navigation.choose(id)}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5" /></svg></button>;
  const points = (framing || destinations.length > 0) && <nav className="composition-camera-points" aria-label="Camera points">
    {tour.available && <button type="button" className="work-button composition-camera-tour" aria-pressed={tour.playing}
      aria-label={tour.playing ? 'Stop the tour' : 'Play the camera points'} title={tour.playing ? 'Stop the tour' : 'Play the camera points'}
      onClick={tour.toggle}>{tour.playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}</button>}
    {point('whole', 'Whole work', navigation.fitted, null)}
    {destinations.map(item => point(item.id, item.name, navigation.cameraPointId === item.id, item.id))}
  </nav>;
  const extra = framing && <span className="camera-framing-frame" data-phone={phone || undefined} aria-hidden="true" />;
  const place = event => {
    if (!editor || event.target.closest('.work-notes button, .work-balloon, a, summary')) return;
    const box = host.current.getBoundingClientRect();
    editor.press({ x: event.clientX - box.left, y: event.clientY - box.top });
  };
  return <WorkRoom {...props} host={host} points={points} zoom={zoom} extra={extra}
    controls={framing && <CameraFraming editor={editor} points={points} zoom={zoom} phone={phone} setPhone={setPhone} />}>
    <div ref={host} className="composition-explorer-viewport" tabIndex={0} role="group"
      aria-label={`${name} canvas`} data-alone={alone || undefined} onKeyDown={navigation.onKeyDown}
      onClickCapture={event => { touched.current = event.nativeEvent.pointerType === 'touch'; }} onClick={place} onDoubleClick={framing ? undefined : doubleClick}
      data-camera-scale={navigation.camera?.scale} data-camera-x={navigation.camera?.offset.x} data-camera-y={navigation.camera?.offset.y}>
      <CompositionOverviewPreview model={model} name={name} camera={navigation.drawing} emptyHint={null}
        presenting still={Boolean(framing)} />
      <WorkNotes ref={dots} host={host} area={model.area} points={editor?.points || destinations} color={entry.draft.cameraPoints?.color}
        chosenId={cameraPointId} hereId={hereId} onChoose={choose} onHere={setHereId} editor={editor} panel={panel} />
    </div>
  </WorkRoom>;
}

const drawnWork = host => host?.querySelector('.composition-overview-canvas');

const overWork = (host, { clientX: x, clientY: y }) => {
  const box = drawnWork(host)?.getBoundingClientRect();
  return Boolean(box) && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
};

// The room of the work, with the information (`panel`: 'open' or 'leaving') over
// it. The room keeps its size, so the work never changes with the information.
function WorkRoom({ entry, artist, step, position, host, panel, setPanel, onBeside, points, zoom, controls, extra, children }) {
  const stage = useRef(null), information = useRef(null), panelId = useId();
  usePointerActivity(stage);
  const open = panel === 'open';
  const toggle = controls ? null : () => setPanel(open ? 'leaving' : 'open');
  useEffect(() => {
    if (panel !== 'leaving') return undefined;
    // Closed with the keyboard inside, focus returns to the button that opens it.
    if (stage.current.querySelector('.work-information')?.contains(document.activeElement)) information.current?.focus({ preventScroll: true });
    const timer = setTimeout(() => setPanel(null), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : PANEL_MS);
    return () => clearTimeout(timer);
  }, [panel, setPanel]);
  useWorkKeys({ stage, step, toggle });
  useClickBeside(host, onBeside);
  return <section ref={stage} className="composition-explorer-stage" aria-label={`View ${entry.name}`} data-panel={panel === 'open' || undefined}>
    <div className="work-room">
      {children}
      {step && <>
        <button type="button" className="work-button gallery-step" data-direction="previous" aria-label="Previous scape"
          onClick={() => step(-1)}><ChevronLeft aria-hidden="true" /></button>
        <button type="button" className="work-button gallery-step" data-direction="next" aria-label="Next scape"
          onClick={() => step(1)}><ChevronRight aria-hidden="true" /></button>
      </>}
      {extra}
      {controls || <div className="work-controls">
        <div className="work-controls-points">{points}</div>
        <div className="work-controls-tools">
          {position && <span className="work-controls-position">{position}</span>}
          {zoom}
        </div>
      </div>}
    </div>
    {panel && <WorkInformation id={panelId} entry={entry} artist={artist} leaving={panel === 'leaving'} />}
    {/* The label beside the work: its name opens the information and closes it again. */}
    {toggle && <button ref={information} type="button" className="work-caption" aria-label={open ? `Close information about ${entry.name}` : `About ${entry.name}`}
      title={open ? undefined : 'About this work (I)'} aria-expanded={open} aria-controls={panel ? panelId : undefined} onClick={toggle}>
      <span className="work-caption-title">{entry.name}</span><Plus aria-hidden="true" />
    </button>}
  </section>;
}

const PANEL_MS = 260;

// Marks the stage while the pointer moves over it, and for a moment after.
function usePointerActivity(stage) {
  useEffect(() => {
    const node = stage.current;
    let timer = 0;
    const rest = () => { delete node.dataset.pointerActive; };
    const move = event => {
      if (event.pointerType !== 'mouse') return;
      node.dataset.pointerActive = '';
      clearTimeout(timer); timer = setTimeout(rest, 1600);
    };
    node.addEventListener('pointermove', move);
    node.addEventListener('pointerleave', rest);
    return () => { clearTimeout(timer); rest(); node.removeEventListener('pointermove', move); node.removeEventListener('pointerleave', rest); };
  }, [stage]);
}

// A click beside the work goes back. A drag, however it ends, never does. The
// press is read at the window, before the drag (useSpacePan) claims it there.
function useClickBeside(host, onBeside) {
  const latest = useRef(null); latest.current = onBeside;
  useEffect(() => {
    const node = host.current;
    let press = null;
    const point = event => ({ x: event.clientX, y: event.clientY });
    const down = event => { press = event.isPrimary && node.contains(event.target) && !overWork(node, event) ? point(event) : null; };
    const click = event => {
      const still = press && !pressTravelled(press, point(event));
      press = null;
      if (still && !event.target.closest('a, button') && !overWork(node, event)) latest.current?.();
    };
    window.addEventListener('pointerdown', down, true);
    node.addEventListener('click', click, true);
    return () => { window.removeEventListener('pointerdown', down, true); node.removeEventListener('click', click, true); };
  }, [host]);
}

// The window in front owns the keyboard; a work behind it waits.
export function ownsKeys(node, event) {
  const windowAround = target => target?.closest?.('[role="dialog"], dialog') || null;
  const own = windowAround(node), front = [...document.querySelectorAll('dialog:modal')].at(-1);
  return !event.defaultPrevented && (windowAround(event.target) === own || event.target === document.body) && (!front || front === own)
    && !event.target?.closest?.('input, textarea, select, [contenteditable="true"]');
}

// I opens and closes the information, and the left and right arrows step
// between works unless the work itself has the keyboard (there they move it).
function useWorkKeys({ stage, step, toggle }) {
  const latest = useRef(null); latest.current = { step, toggle };
  useEffect(() => {
    const key = event => {
      if (event.ctrlKey || event.metaKey || event.altKey || !ownsKeys(stage.current, event)) return;
      const { step: go, toggle: information } = latest.current;
      if (information && event.key.toLowerCase() === 'i') { event.preventDefault(); information(); return; }
      const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!go || !direction || event.target?.closest?.('.composition-explorer-viewport')) return;
      event.preventDefault();
      go(direction);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [stage]);
}
