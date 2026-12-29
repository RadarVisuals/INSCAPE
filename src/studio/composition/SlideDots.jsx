import './slideDots.css';

// More dots than this are no longer read at a glance.
const MOST_DOTS = 5;

// Says that a tile holds more than it shows, and turns to the next slide.
// With the keyboard the tile itself turns, with the arrows.
export default function SlideDots({ count, active, zIndex, onNext }) {
  const next = event => {
    event.stopPropagation();
    onNext();
  };
  return <button type="button" className="composition-slide-dots" style={{ zIndex }} tabIndex={-1}
    aria-label={`Next slide, now ${active + 1} of ${count}`} title="Next" onClick={next}>
    <span>{count > MOST_DOTS ? `${active + 1}/${count}`
      : Array.from({ length: count }, (_, index) => <i key={index} data-active={index === active || undefined} />)}</span>
  </button>;
}
