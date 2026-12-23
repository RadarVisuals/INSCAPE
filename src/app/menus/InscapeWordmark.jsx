import './inscapeWordmark.css';

// The Inscape wordmark: the word in lowercase, as live text in Google Sans.
export default function InscapeWordmark({ className, label = 'Inscape' }) {
  const classes = className ? 'inscape-wordmark ' + className : 'inscape-wordmark';
  return <span className={classes} role={label ? 'img' : undefined}
    aria-label={label || undefined} aria-hidden={label ? undefined : 'true'}>inscape</span>;
}
