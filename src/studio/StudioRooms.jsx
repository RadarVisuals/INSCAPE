import './studioRooms.css';

const rooms = [
  { label: 'Scapes', key: 'scapes' },
  { label: 'Library', key: 'library' },
  { label: 'Writing', soon: 'Articles and texts linked to your scapes. Coming soon.' },
  { label: 'Profile', soon: 'Design the front of your profile card. Coming after the alpha.' },
];

// The rooms of the Studio, shared by the Scapes overview and the Library.
export default function StudioRooms({ current, onScapes, onLibrary }) {
  const open = { scapes: onScapes, library: onLibrary };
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
