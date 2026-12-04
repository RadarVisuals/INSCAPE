import test from 'node:test';
import assert from 'node:assert/strict';
import { artworkDocumentProjection } from './artworkDocumentProjection.js';

test('host projection accepts signed affine geometry and copies it without accepting CSS', () => {
  const value = { width: 96, height: 64, matrix: [0, -2.5, -2.5, 0, 170.25, 300] };
  const projected = artworkDocumentProjection(value);
  assert.deepEqual(projected, value);
  value.matrix[0] = 9;
  assert.equal(projected.matrix[0], 0);
  assert.equal(artworkDocumentProjection(null), null);
});

test('host projection rejects nonfinite, sparse, singular and unbounded numeric input', () => {
  const value = { width: 96, height: 64, matrix: [1, 0, 0, 1, 0, 0] };
  const sparse = new Array(6);
  sparse[0] = sparse[3] = 1;
  for (const invalid of [
    undefined,
    {},
    { ...value, width: 0 },
    { ...value, height: Infinity },
    { ...value, width: 1e8 },
    { ...value, matrix: 'matrix(1,0,0,1,0,0)' },
    { ...value, matrix: [0, 0, 0, 0, 1, 1] },
    { ...value, matrix: sparse },
    ...[NaN, Infinity, '1', undefined, 1e10].map(number => ({ ...value, matrix: [1, 0, 0, 1, number, 0] })),
  ])
    assert.equal(artworkDocumentProjection(invalid), undefined);
});
