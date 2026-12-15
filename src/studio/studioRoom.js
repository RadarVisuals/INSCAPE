// Scapes and Profile both live on the Studio overview. It opens on the room
// chosen last, also when the choice was made from the Library or Writing.
let overviewRoom = null;
export const studioOverviewRoom = () => overviewRoom;
export const rememberStudioRoom = room => { overviewRoom = room; };

// Before a room is chosen, a maker without a published Profile page starts
// on Profile: that page comes first. While that is unknown, Scapes.
export function defaultStudioRoom(chosen, profilePagePublished) {
  if (chosen) return chosen;
  return profilePagePublished === false ? 'profile' : 'scapes';
}
