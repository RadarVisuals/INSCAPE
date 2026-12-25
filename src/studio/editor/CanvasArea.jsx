import { useEffect, useLayoutEffect, useRef } from 'react';
import { useSpaceCamera } from './SpaceCamera.jsx';
import { useCanvasArea } from './CanvasAreaContext.jsx';
import { useInterfaceTheme } from '../../app/theme/interfaceTheme.js';
import { paintOf } from '../../app/theme/pageColours.js';
import { shownPageColours } from '../../profile/identity/productionIdentityDossierViewModel.js';
import { useEditorCells } from '../composition/EditorCellsContext.jsx';
import { canvasColor, themeCanvasColor } from '../composition/scapeColors.js';
import { isProfilePage } from '../composition/profilePage.js';
import { profileTileInk } from '../composition/profileTileInk.js';
import VisitorLightField from '../../profile/VisitorLightField.jsx';
import '../../profile/visitorProfile.css';
import './canvasArea.css';

const readPalette = (host, canvas) => ({ surface: getComputedStyle(host).backgroundColor,
  edge: getComputedStyle(canvas).color });

// Inscape's own grain (inscapeGrain.css), for the surround drawn here.
const grain = new Image();
grain.src = '/assets/noise-samples/grain-inscape.png';

// Around a canvas lies a shade of the Studio's own surface:
// darker on a light one, lighter on a very dark one, whatever the canvas colour.
const surroundTint = (ctx, color) => {
  ctx.fillStyle = '#000'; ctx.fillStyle = color;
  const value = ctx.fillStyle, hex = value.startsWith('#') ? value.slice(1) : '';
  const channels = hex.length === 6 ? [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16))
    : (value.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
  const [r = 0, g = 0, b = 0] = channels;
  const light = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return light < 0.12 ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.28)';
};

export default function CanvasArea({ hostRef }) {
  const { mode, palette: paletteId } = useInterfaceTheme();
  const { area, showOutside } = useCanvasArea();
  const cells = useEditorCells(), composition = cells?.store.getComposition();
  const appearance = { ...composition, ...cells?.paintedAppearance };
  // The editor shows the grid outline only when the page shows it too.
  const showFrame = composition ? composition.showFrame === true : true;
  // The Profile page has no canvas to see: the background in the maker's colours
  // lies behind its tiles, as visitors see it.
  const groundless = Boolean(composition) && isProfilePage(cells.store.getCompositionId());
  const field = groundless ? paintOf(shownPageColours(composition.profileAddress, composition.identityPresentation?.brand), mode) : null;
  const ground = groundless ? null : canvasColor(appearance);
  const guideInk = profileTileInk(null, themeCanvasColor(mode));
  const colors = useRef(null); colors.current = composition ? { ...appearance, ground, groundless, guideInk } : null;
  const frameVisible = useRef(showFrame); frameVisible.current = showFrame;
  const outside = useRef(showOutside); outside.current = showOutside;
  const currentArea = useRef(area); currentArea.current = area;
  const node = useRef(null), shade = useRef(null), outline = useRef(null), repaint = useRef(null);
  const palette = useRef(null);
  const { getCamera, subscribeCameraPaint, scale, offset } = useSpaceCamera();
  // Canvas pixels do not inherit CSS. Resolve the shared palette only when its
  // preferences change; camera frames reuse these colours without style measurements.
  useLayoutEffect(() => {
    const read = () => {
      if (!hostRef.current || !node.current) return;
      palette.current = readPalette(hostRef.current, node.current);
      repaint.current?.(getCamera());
    };
    read();
    // A switch between light and dark fades: its colours arrive a moment later.
    document.activeViewTransition?.updateCallbackDone.then(read, () => {});
  }, [hostRef, getCamera, mode, paletteId]);
  useEffect(() => {
    const canvas = node.current, host = hostRef.current;
    if (!canvas || !host) return;
    palette.current = readPalette(host, canvas);
    let width = host.clientWidth, height = host.clientHeight;
    const paint = ({ scale, offset }) => {
      const density = globalThis.devicePixelRatio || 1;
      const w = Math.round(width * density), h = Math.round(height * density);
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      const ctx = canvas.getContext('2d');
      const left = offset.x + currentArea.current.left * scale, top = offset.y + currentArea.current.top * scale;
      const frameWidth = currentArea.current.width * scale, frameHeight = currentArea.current.height * scale;
      const radius = Math.min((colors.current?.frameRadius || 0) * scale, frameWidth / 2, frameHeight / 2);
      const framePath = context => context.roundRect(left, top, frameWidth, frameHeight, radius);
      ctx.setTransform(density, 0, 0, density, 0, 0); ctx.clearRect(0, 0, width, height);
      const { surface } = palette.current;
      // Fills the current path as the area around the canvas.
      const fillSurround = context => {
        context.fillStyle = surface;
        context.fill('evenodd');
        if (!colors.current) return;
        context.fillStyle = surroundTint(context, surface);
        context.fill('evenodd');
        if (!grain.naturalWidth) return;
        context.save();
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.fillStyle = context.createPattern(grain, 'repeat');
        context.fill('evenodd');
        context.restore();
      };
      ctx.beginPath(); ctx.rect(0, 0, width, height);
      if (!colors.current) framePath(ctx);
      const { groundless } = colors.current || {};
      if (!groundless) fillSurround(ctx);
      if (colors.current && !groundless) {
        // Over the surround, so only one anti-aliased edge meets the eye.
        ctx.fillStyle = colors.current.ground || surface;
        ctx.beginPath(); framePath(ctx); ctx.fill();
      }
      if (frameVisible.current && !colors.current) {
        ctx.strokeStyle = palette.current.edge; ctx.lineWidth = 1 / density;
        ctx.strokeRect(left, top, currentArea.current.width * scale, currentArea.current.height * scale);
      }
      if (outline.current) Object.assign(outline.current.style, {
        display: colors.current ? 'block' : 'none',
        left: `${left}px`, top: `${top}px`, width: `${frameWidth}px`, height: `${frameHeight}px`,
        borderRadius: `${radius}px`, borderColor: colors.current?.frameColor || palette.current.edge,
      });
      // With the page's frame line off, a faint dashed edge marks the canvas
      // in the studio only; the published page shows no line.
      outline.current?.classList.toggle('canvas-area-frame--guide', Boolean(colors.current) && !frameVisible.current);
      outline.current?.style.setProperty('--guide-ink', colors.current?.guideInk || '');
      const ghost = shade.current;
      if (ghost) {
        if (!outside.current && !colors.current) { ghost.width = ghost.height = 0; return; }
        if (ghost.width !== w) ghost.width = w;
        if (ghost.height !== h) ghost.height = h;
        const dim = ghost.getContext('2d');
        dim.setTransform(density, 0, 0, density, 0, 0); dim.clearRect(0, 0, width, height);
        if (outside.current) {
          dim.beginPath(); dim.rect(0, 0, width, height); framePath(dim);
          dim.globalAlpha = .65; fillSurround(dim);
        }
        dim.globalAlpha = 1;
        if (colors.current) {
          // Mask only the rounded corners; artwork outside the editing area
          // keeps its existing editor visibility and interaction.
          if (radius && !groundless) {
            dim.beginPath(); dim.rect(left, top, frameWidth, frameHeight); framePath(dim); fillSurround(dim);
          }
        }
      }
    };
    repaint.current = paint;
    grain.decode().then(() => repaint.current?.(getCamera()), () => {});
    const observer = new ResizeObserver(() => { width = host.clientWidth; height = host.clientHeight; paint(getCamera()); });
    observer.observe(host); paint(getCamera());
    const unsubscribe = subscribeCameraPaint(paint);
    return () => { observer.disconnect(); unsubscribe(); repaint.current = null; };
  }, [hostRef, getCamera, subscribeCameraPaint]);
  useLayoutEffect(() => { repaint.current?.(getCamera()); }, [getCamera, scale, offset, area.left, area.top, area.width, area.height, showOutside, showFrame, appearance.frameColor, ground, groundless, guideInk, appearance.frameRadius]);
  const style = { position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', color: 'var(--color-border-strong)' };
  return <>{field && <div className="visitor-publication canvas-area-field" data-palette={field.palette} style={field.style} aria-hidden="true"><VisitorLightField /></div>}
    <canvas ref={node} data-canvas-area={`${area.width}x${area.height}`} data-show-frame={showFrame} data-canvas-left={area.left} data-canvas-top={area.top} aria-hidden="true" style={{ ...style, zIndex: 0 }} />
    <canvas ref={shade} data-space-outside-shade aria-hidden="true" style={{ ...style, zIndex: 70, display: composition || showOutside ? undefined : 'none' }} />
    <div ref={outline} className="canvas-area-frame" aria-hidden="true" /></>;
}
