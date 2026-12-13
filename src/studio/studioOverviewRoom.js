// Scapes and Profile both live on the Studio overview. It opens on the room
// chosen last, also when the choice was made from the Library, Writing or a
// switch to another profile.
let overviewRoom = 'scapes';
export const studioOverviewRoom = () => overviewRoom;
export const rememberStudioRoom = room => { overviewRoom = room; };
