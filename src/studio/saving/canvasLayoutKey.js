import { FIRST_COMPOSITION_ID } from './domain/compositionCollection.js';

// The original canvas uses the profile's unsuffixed layout cache key.
export const canvasLayoutKey = (profile, id = FIRST_COMPOSITION_ID) =>
  `inscape:canvas:layout:v2:${profile.toLowerCase()}${id === FIRST_COMPOSITION_ID ? '' : `:${id}`}`;
