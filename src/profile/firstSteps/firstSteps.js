import { curatedAssetIds } from '../../library/curationStore.js';
import { LANDING_ID } from '../../studio/saving/domain/compositionCollection.js';

function parse(raw) {
  if (typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function libraryHoldsWorks(raw) {
  const workspace = parse(raw);
  if (!workspace) return false;
  const folders = Array.isArray(workspace.folders) ? workspace.folders : [];
  return curatedAssetIds({ ...workspace, folders }).length > 0;
}

function profilePageHoldsWorks(raw) {
  const collection = parse(raw);
  const compositions = Array.isArray(collection?.compositions) ? collection.compositions : [];
  const landing = compositions.find(item => item?.id === LANDING_ID);
  const images = landing?.content?.imageModules;
  return Array.isArray(images) && images.length > 0;
}

// Reads the saved workspace rows of a profile: which first steps are done.
// Publishing is the last step; once it is done the first steps disappear.
export function firstStepsProgress({ library = null, compositions = null } = {}) {
  return {
    library: libraryHoldsWorks(library),
    profilePage: profilePageHoldsWorks(compositions),
  };
}
