// Apply device colors before the first stylesheet paint. The theme store owns later changes.
try {
  const root = document.documentElement;
  const mode = localStorage.getItem('inscape:interface-theme');
  const palette = localStorage.getItem('inscape:interface-palette');
  if (mode === 'light') root.dataset.interfaceTheme = mode;
  if (['oxblood', 'saffron', 'storm-glass', 'brass-ink'].includes(palette)) root.dataset.palette = palette;
} catch { /* The default colors also work without device storage. */ }
