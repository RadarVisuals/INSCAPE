import { changeInterfaceMode, useInterfaceTheme } from './interfaceTheme.js';

const MODES = [['dark', 'Dark'], ['light', 'Light']];

export default function InterfaceThemeToggle() {
  const { mode, error } = useInterfaceTheme();
  return <>
    <div className="studio-window-segments" role="group" aria-label="Interface appearance">
      {MODES.map(([value, label]) => <button key={value} type="button" aria-pressed={mode === value}
        onClick={() => changeInterfaceMode(value)}>{label}</button>)}
    </div>
    {error && <p role="alert">{error}</p>}
  </>;
}
