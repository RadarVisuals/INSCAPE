import { ARTICLE_FONTS } from '../text/domain/article.js';
import { DARK_INK } from './profileTileInk.js';
import './cellCaption.css';

// A short line under a cell's current page. Its ink follows the cell's
// colour, so it stays readable on light and dark cells alike. The editor and
// the visitor page draw it the same way.
export default function CellCaption({ text, ink, font, size, style }) {
  if (!text) return null;
  const fontFamily = ARTICLE_FONTS.find(entry => entry.id === font)?.family;
  return <div className="composition-cell-caption-frame" style={style}>
    <p className="composition-cell-caption" data-ink={ink === DARK_INK ? 'dark' : 'light'}
      style={{ color: ink, fontSize: size, fontFamily }}>
      {text}
    </p>
  </div>;
}
