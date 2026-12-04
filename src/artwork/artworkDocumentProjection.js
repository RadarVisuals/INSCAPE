// The opaque host accepts geometry, never CSS supplied by an artwork. Keep this
// function self-contained: the host embeds the same validator in its document.
export function artworkDocumentProjection(value) {
  if (value === null) return null;
  if (
    !value ||
    !Number.isFinite(value.width) ||
    value.width <= 0 ||
    value.width > 1e7 ||
    !Number.isFinite(value.height) ||
    value.height <= 0 ||
    value.height > 1e7 ||
    !Array.isArray(value.matrix) ||
    value.matrix.length !== 6
  )
    return undefined;
  const [a, b, c, d, e, f] = value.matrix;
  if (
    ![a, b, c, d, e, f].every(number => Number.isFinite(number) && Math.abs(number) <= 1e9) ||
    !Number.isFinite(a * d - b * c) ||
    a * d - b * c === 0
  )
    return undefined;
  return { width: value.width, height: value.height, matrix: [a, b, c, d, e, f] };
}
