import { STUDIO_REVIEW_ASSETS, STUDIO_REVIEW_PROFILE } from '../../editor/editorDevelopmentFixture.js';

export const filledAssets = STUDIO_REVIEW_ASSETS.map((asset, index) => index === 0
  ? { ...asset, attributes: [{ key: 'Selected artwork', value: 'Vector creature', type: 'string' }] } : asset);
export const filledProfile = STUDIO_REVIEW_PROFILE;
