// The Inscape wordmark, drawn from the one brand file so every screen shows
// the same mark. Its letters take the text colour, its corner the accent.
export default function InscapeWordmark({ className }) {
  return <svg className={className} viewBox="0 0 480 154" aria-hidden="true">
    <use href="/assets/brand/inscape-wordmark-new.svg#inscape-wordmark" />
  </svg>;
}
