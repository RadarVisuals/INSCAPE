import { useEffect, useRef } from 'react';
import './founderMark.css';

// Where the light rests when nobody moves: off to the side, so the foil
// shows only as a faint print until the card is moved under it.
const REST = { x: -1.5, y: .5 };

// Inscape's founder mark: a seal, the word Founder and the Inscape wordmark
// in silver foil, with a foil edge round the whole card. The foil catches
// the light as the pointer moves over the card, or as a phone tilts, and
// goes dull again from the other side. A picture on the card stays still,
// so it cannot pass for this.
export default function FounderMark({ title = 'INSCAPE founder' }) {
  const ref = useRef(null);
  useEffect(() => {
    const mark = ref.current;
    if (!mark) return undefined;
    // The light is set on the card, so the card's foil edge catches it too.
    const whole = mark.closest('.composition-profile-card, .visitor-profile-card');
    const card = whole || mark.closest('.visitor-copy') || mark.parentElement;
    const lit = whole || mark;
    let frame = 0;
    let light = REST;
    const paint = () => {
      frame = 0;
      lit.style.setProperty('--foil-x', `${(light.x * 100).toFixed(1)}%`);
      lit.style.setProperty('--foil-y', `${(light.y * 100).toFixed(1)}%`);
      // How far the pointer is from the card's middle, -1 to 1 each way.
      const off = value => Math.max(-1, Math.min(1, (value - .5) * 2)).toFixed(3);
      lit.style.setProperty('--veil-x', light === REST ? 0 : off(light.x));
      lit.style.setProperty('--veil-y', light === REST ? 0 : off(light.y));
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
      const across = Math.max(-1, Math.min(1, event.gamma / 35));
      const along = Math.max(-1, Math.min(1, (event.beta - 45) / 35));
      shine({ x: .5 + across * .7, y: .5 + along * .5 });
    };
    paint();
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('deviceorientation', tilt, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      lit.style.removeProperty('--foil-x');
      lit.style.removeProperty('--foil-y');
      lit.style.removeProperty('--veil-x');
      lit.style.removeProperty('--veil-y');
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
