import './pageTexture.css';

// The maker's grain over the whole page, above every tile: fine film grain or
// coarse concrete. It never catches the pointer.
export default function PageTexture({ texture, className = '', zIndex }) {
  if (!texture) return null;
  return <div aria-hidden="true" className={`page-texture ${className}`} data-kind={texture.kind}
    style={{ opacity: texture.strength, zIndex }} />;
}
