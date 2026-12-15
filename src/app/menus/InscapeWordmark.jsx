import './inscapeWordmark.css';

// The Inscape wordmark: the word as live text in the interface font (Sora).
export default function InscapeWordmark({ className, label = 'Inscape' }) {
  const classes = className ? 'inscape-wordmark ' + className : 'inscape-wordmark';
  return <span className={classes} role={label ? 'img' : undefined}
    aria-label={label || undefined} aria-hidden={label ? undefined : 'true'}>Inscape</span>;
}
