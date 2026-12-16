import './studioRooms.css';

const rooms = [
  { label: 'Profile', key: 'profile' },
  { label: 'Library', key: 'library' },
  { label: 'Writing', key: 'writing' },
  { label: 'Scapes', key: 'scapes' },
];

// Scapes and Profile both live on the Studio overview. It opens on the room
// chosen last, also when the choice was made from the Library or Writing;
// first on the Profile page, the house visitors walk through.
let overviewRoom = 'profile';
export const studioOverviewRoom = () => overviewRoom;
export const rememberStudioRoom = room => { overviewRoom = room; };

// From the Library or Writing, open the Studio overview on one of its rooms.
export const overviewRoomOpeners = openStudio => openStudio && {
  onScapes: () => { rememberStudioRoom('scapes'); openStudio(); },
  onProfile: () => { rememberStudioRoom('profile'); openStudio(); },
};

// The rooms of the Studio, shared by the Scapes overview and the Library.
export default function StudioRooms({ current, onScapes, onLibrary, onWriting, onProfile }) {
  const open = { scapes: onScapes, library: onLibrary, writing: onWriting, profile: onProfile };
  return (
    <nav className="studio-rooms" aria-label="Studio">
      {rooms.map(room =>
        room.soon ? (
          <span key={room.label} aria-disabled="true" title={room.soon}>
            {room.label}
          </span>
        ) : (
          <button
            key={room.label}
            type="button"
            aria-current={current === room.key ? 'page' : undefined}
            disabled={current !== room.key && !open[room.key]}
            onClick={current === room.key ? undefined : open[room.key]}
          >
            {room.label}
          </button>
        )
      )}
    </nav>
  );
}
