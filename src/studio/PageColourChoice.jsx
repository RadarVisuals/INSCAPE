import { useInterfaceTheme } from '../app/theme/interfaceTheme.js';
import { interfacePalettes, isHue, paintOf } from '../app/theme/pageColours.js';

const FIRST_HUE = 285;

function Swatch({ colours, label, chosen, onChoose }) {
  const { mode } = useInterfaceTheme();
  const { palette, style } = paintOf(colours, mode);
  return <button type="button" className="studio-page-colour" aria-pressed={chosen} onClick={onChoose}>
    <span className="studio-page-swatch" data-palette={palette} style={style} aria-hidden="true"><i /></span>
    {label}
  </button>;
}

// The colours of the maker's page: Inscape's palettes for everyone, and with
// `free` any hue. `onSlide` follows the slider, `onChange` is a finished choice.
export default function PageColourChoice({ colours, free, onChange, onSlide }) {
  const own = isHue(colours);
  return <>
    <div className="studio-page-colours" role="group" aria-label="Page colours">
      {Object.entries(interfacePalettes).map(([id, label]) => <Swatch key={id} colours={id} label={label}
        chosen={colours === id} onChoose={() => onChange(id)} />)}
      {free && <Swatch colours={own ? colours : FIRST_HUE} label="Your own" chosen={own}
        onChoose={() => { if (!own) onChange(FIRST_HUE); }} />}
    </div>
    {free && own && <label className="studio-brand-field">
      <span>Hue</span>
      <input type="range" className="studio-page-hue" min="0" max="359" value={colours}
        onChange={event => onSlide(Number(event.target.value))} />
      <small>Inscape keeps the lightness right, so your text stays readable in every hue.</small>
    </label>}
  </>;
}
