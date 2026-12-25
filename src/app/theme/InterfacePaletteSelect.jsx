import { interfaceTheme, useInterfaceTheme } from './interfaceTheme.js';
import { interfacePalettes } from './pageColours.js';

// The Studio's own colours on this device. A maker's page has its own, so there
// is nothing to choose while one is in view.
export default function InterfacePaletteSelect() {
  const { palette, page } = useInterfaceTheme();
  if (page !== null) return null;
  return <label className="studio-window-row">
    <span>Studio colours</span>
    <select aria-label="Studio colours" value={palette} onChange={event => interfaceTheme.setPalette(event.target.value)}>
      {Object.entries(interfacePalettes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select>
  </label>;
}
