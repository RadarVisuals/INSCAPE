import { ARTICLE_FONTS } from '../text/domain/article.js';
import { cellGround, profileTileInk } from './profileTileInk.js';
import './cellCaption.css';

// A short line under a cell's current page, in ink that suits the cell's
// colour. It sits on a label of that colour, so it stays readable where a
// work runs under it. The editor and the visitor page draw it the same way.
export default function CellCaption({ text, shape, page, font, size, style }) {
  if (!text) return null;
  const fontFamily = ARTICLE_FONTS.find(entry => entry.id === font)?.family;
  const [red, green, blue] = cellGround(shape, page);
  const captionStyle = {
    color: profileTileInk(shape, page),
    background: `rgb(${red} ${green} ${blue} / .86)`,
    fontSize: size,
    fontFamily,
  };
  return <div className="composition-cell-caption-frame" style={style}>
    <p className="composition-cell-caption" style={captionStyle}>{text}</p>
  </div>;
}
