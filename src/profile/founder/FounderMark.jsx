import { useEffect, useRef } from 'react';
import './founderMark.css';

// Where the light rests when nobody moves: off to the side, so the foil
// shows only as a faint print until the card is moved under it.
const REST = { x: -.4, y: .5 };

// Inscape's founder mark: a seal, the word Founder and the Inscape wordmark
// in foil. The foil catches the light as the pointer moves over the card,
// or as a phone tilts, and goes dark again from the other side. A picture
// on the card stays still, so it cannot pass for this.
export default function FounderMark({ title = 'INSCAPE founder' }) {
  const ref = useRef(null);
  useEffect(() => {
    const mark = ref.current;
    if (!mark) return undefined;
    const card = mark.closest('.composition-profile-card, .visitor-profile-card, .visitor-copy') || mark.parentElement;
    let frame = 0;
    let light = REST;
    const paint = () => {
      frame = 0;
      mark.style.setProperty('--foil-x', `${(light.x * 100).toFixed(1)}%`);
      mark.style.setProperty('--foil-y', `${(light.y * 100).toFixed(1)}%`);
    };
    const shine = next => {
      light = next;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    // The pointer's place over the card, from 0 to 1 each way. Listening on
    // the window keeps it working where the card lets clicks pass through.
    const move = event => {
      const box = card.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width;
      const y = (event.clientY - box.top) / box.height;
      const near = x > -.15 && x < 1.15 && y > -.15 && y < 1.15;
      shine(near ? { x, y } : REST);
    };
    const tilt = event => {
      if (event.gamma == null || event.beta == null) return;
      shine({ x: .5 + Math.max(-1, Math.min(1, event.gamma / 35)) * .7, y: .5 + Math.max(-1, Math.min(1, (event.beta - 45) / 35)) * .5 });
    };
    paint();
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('deviceorientation', tilt, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('deviceorientation', tilt);
    };
  }, []);
  return <p ref={ref} className="inscape-founder" title={`${title} · verified by Inscape`}>
    <span className="inscape-founder-seal" aria-hidden="true" />
    <span className="inscape-founder-label">Founder</span>
    <span className="inscape-founder-wordmark" role="img" aria-label="Inscape" />
  </p>;
}
