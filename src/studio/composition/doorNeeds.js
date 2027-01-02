import { doorWorks, folderIds } from '../../profile/doors.js';
import { LANDING_ID } from '../saving/domain/compositionCollection.js';
import { withoutMenu } from './folderPage.js';
import { asVisitorsSeeIt } from './scapeTiles.js';

// Why a door cannot lead to this scape yet, or null.
export const doorReason = scape => doorWorks(asVisitorsSeeIt(scape).draft).length ? null : `“${scape.name}” has no works yet.`;

// A folder from before its menu stood above the works changes once it is opened,
// so its maker arranges the page visitors see.
export function freeMenuCell(store, opened) {
  if (!folderIds(store.readComposition(LANDING_ID)?.draft).includes(opened)) return;
  const draft = store.readComposition(opened)?.draft;
  if (draft && withoutMenu(draft) !== draft) store.updateSpaceContent(opened, value => withoutMenu(value), 'Put the menu above the works');
}
