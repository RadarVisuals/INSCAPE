import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, ChevronLeft, ChevronRight, Play, Pause, Info } from 'lucide-react';
import CompositionOverviewPreview from './CompositionOverviewPreview.jsx';
import CameraFraming from './CameraFraming.jsx';
import LiveArtwork from './LiveArtwork.jsx';
import WorkInformation from './WorkInformation.jsx';
import ArtworkJoystick from '../studio/composition/ArtworkJoystick.jsx';
import useCanvasViewport from './useCanvasViewport.js';
import useCameraTour from './useCameraTour.js';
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
      <LiveArtwork entry={props.entry} onReady={controls => { setSteer(() => controls.steer); onReady(); }} />
    </div>
  </WorkRoom>;
}

function StillWork(props) {
  const { entry, memory, framing, panel } = props, { model, name } = entry;
  const host = useRef(null);
  const destinations = useMemo(() => canvasDestinations(entry.draft).filter(item => item.view), [entry.draft]);
  const navigation = useCanvasViewport({ hostRef: host, area: model.area, destinations, memory, whole: Boolean(entry.artwork) });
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
  const tour = useCameraTour({ host, navigation, destinations, tour: entry.draft.cameraPoints?.tour });
  const [phone, setPhone] = useState(false);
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
  return <WorkRoom {...props} host={host} points={points} zoom={zoom} extra={framing && <span className="camera-framing-frame" data-phone={phone || undefined} aria-hidden="true" />}
    controls={framing && <CameraFraming framing={framing} host={host} navigation={navigation} points={points} zoom={zoom} phone={phone} setPhone={setPhone} />}>
    <div ref={host} className="composition-explorer-viewport" tabIndex={0} role="group"
      aria-label={`${name} canvas`} data-alone={alone || undefined} onKeyDown={navigation.onKeyDown}
      onClickCapture={event => { touched.current = event.nativeEvent.pointerType === 'touch'; }} onDoubleClick={doubleClick}
      data-camera-scale={navigation.camera?.scale} data-camera-x={navigation.camera?.offset.x} data-camera-y={navigation.camera?.offset.y}>
      <CompositionOverviewPreview model={model} name={name} camera={navigation.drawing} emptyHint={null} presenting />
    </div>
  </WorkRoom>;
}

const drawnWork = host => host?.querySelector('.composition-overview-canvas');

const overWork = (host, { clientX: x, clientY: y }) => {
  const box = drawnWork(host)?.getBoundingClientRect();
  return Boolean(box) && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
};

// The room of the work, with the information (`panel`: 'open' or 'leaving')
// taking its own part of the screen.
function WorkRoom({ entry, artist, step, position, host, panel, setPanel, onBeside, points, zoom, controls, extra, children }) {
  const stage = useRef(null), information = useRef(null), panelId = useId();
  usePointerActivity(stage);
  useRoomGlide(host, panel === 'open');
  const closePanel = () => setPanel('leaving');
  const toggle = controls ? null : () => { if (panel === 'open') closePanel(); else setPanel('open'); };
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
        <div className="work-controls-information">
          <button ref={information} type="button" className="work-button" aria-label={`About ${entry.name}`} title="About this work (I)"
            aria-expanded={panel === 'open'} aria-controls={panel ? panelId : undefined} onClick={toggle}><Info aria-hidden="true" /></button>
        </div>
        <div className="work-controls-points">{points}</div>
        <div className="work-controls-tools">
          {position && <span className="work-controls-position">{position}</span>}
          {zoom}
        </div>
      </div>}
    </div>
    {panel && <WorkInformation id={panelId} entry={entry} artist={artist} leaving={panel === 'leaving'} onClose={closePanel} />}
  </section>;
}

const PANEL_MS = 260;

// The room changes at once when the information comes or goes. The work, already
// drawn at its new place, glides there from where it was.
function useRoomGlide(host, open) {
  const before = useRef(null), first = useRef(true);
  // Observers run in the order they were made: an effect, not a layout effect,
  // so that the camera has placed the work before it is measured here.
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      const from = before.current, node = drawnWork(host.current);
      before.current = null;
      if (!from || !node || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const to = node.getBoundingClientRect(), room = host.current.getBoundingClientRect();
      // Not drawn yet: nothing to glide from or to.
      if (!from.width || !to.width) return;
      const ratio = from.width / to.width;
      node.parentElement.animate([{ transformOrigin: '0 0', transform:
        `translate(${from.left - room.left - (to.left - room.left) * ratio}px, ${from.top - room.top - (to.top - room.top) * ratio}px) scale(${ratio})` },
      { transformOrigin: '0 0', transform: 'none' }], { duration: PANEL_MS, easing: 'cubic-bezier(.4, 0, .2, 1)' });
    });
    observer.observe(host.current);
    return () => observer.disconnect();
  }, [host]);
  useLayoutEffect(() => {
    if (first.current) { first.current = false; return; }
    before.current = drawnWork(host.current)?.getBoundingClientRect() || null;
  }, [open, host]);
}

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
