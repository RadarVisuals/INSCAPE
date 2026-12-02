import { createContext, useContext } from 'react';

// Gallery owns a bounded neighborhood of mounted previews. Its status renderer
// keeps recovery outside inert thumbnails. Supplying this port opts into
// preparation; actual viewport visibility alone still controls playback.
export const ArtworkPreparation = createContext(null);
export const useArtworkPreparation = () => useContext(ArtworkPreparation);
