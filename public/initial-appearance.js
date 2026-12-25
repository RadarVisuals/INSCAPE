// Apply the device's dark or light before the first stylesheet paint. The theme store owns later changes.
try {
  const root = document.documentElement;
  const mode = localStorage.getItem('inscape:interface-theme');
  if (mode === 'light') root.dataset.interfaceTheme = mode;
} catch { /* The default colors also work without device storage. */ }
