import './studioRooms.css';

// Where you begin, what you make, and what you make it with.
const studioRooms = [
  { label: 'Start', key: 'start' },
  { label: 'Profile page', key: 'profile' },
  { label: 'Scapes', key: 'scapes' },
  { label: 'Writing', key: 'writing' },
  { label: 'Library', key: 'library' },
];

// The rooms of the Studio, shared by its overview, the Library and Writing.
// They stand still, so the wheel over them moves the room below.
export default function StudioRooms({ current, onStart, onScapes, onLibrary, onWriting, onProfile }) {
  const open = { start: onStart, scapes: onScapes, library: onLibrary, writing: onWriting, profile: onProfile };
  return (
    <nav className="studio-rooms" aria-label="Studio" onWheel={event => event.currentTarget.nextElementSibling?.scrollBy(0, event.deltaY)}>
      {studioRooms.map(room => (
        <button
          key={room.key}
          type="button"
          aria-current={current === room.key ? 'page' : undefined}
          disabled={current !== room.key && !open[room.key]}
          onClick={current === room.key ? undefined : open[room.key]}
        >
          {room.label}
        </button>
      ))}
    </nav>
  );
}
