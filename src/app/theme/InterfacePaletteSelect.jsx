import { interfacePalettes, interfaceTheme, useInterfaceTheme } from './interfaceTheme.js';

export default function InterfacePaletteSelect() {
  const { palette } = useInterfaceTheme();
  return <label className="studio-window-row">
    <span>Colour palette</span>
    <select aria-label="Colour palette" value={palette} onChange={event => interfaceTheme.setPalette(event.target.value)}>
      {Object.entries(interfacePalettes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select>
  </label>;
}
