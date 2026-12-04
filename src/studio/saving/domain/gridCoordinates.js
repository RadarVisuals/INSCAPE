// Shared authored scene precision. This small geometry boundary has no draft,
// profile or persistence dependency, so Composition and Display use the same grid.
export const STUDIO_GRID_PRECISION = 9;
const GRID_EPSILON = 1e-7;
export const isStudioGridCoordinate = value => Number.isFinite(value)
  && Math.abs(value * STUDIO_GRID_PRECISION - Math.round(value * STUDIO_GRID_PRECISION)) < GRID_EPSILON;
export const quantizeStudioGridCoordinate = value =>
  Math.round(value * STUDIO_GRID_PRECISION) / STUDIO_GRID_PRECISION;
