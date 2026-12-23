import { Fragment } from 'react';
import { rememberStudioRoom } from './studioRoom.js';
import './studioRooms.css';

// Between lines: where you begin, what you make, and what you make it with.
const roomGroups = [
  [{ label: 'Start', key: 'start' }],
  [
    { label: 'Profile page', key: 'profile' },
    { label: 'Scapes', key: 'scapes' },
    { label: 'Writing', key: 'writing' },
  ],
  [{ label: 'Library', key: 'library' }],
];

// From the Library, Writing or a menu, open the Studio overview on one of its rooms.
export const overviewRoomOpeners = openStudio => {
  if (!openStudio) return openStudio;
  const opener = room => () => { rememberStudioRoom(room); openStudio(); };
  return { onStart: opener('start'), onScapes: opener('scapes'), onProfile: opener('profile') };
};

// The rooms of the Studio, shared by its overview, the Library and Writing.
export default function StudioRooms({ current, onStart, onScapes, onLibrary, onWriting, onProfile }) {
  const open = { start: onStart, scapes: onScapes, library: onLibrary, writing: onWriting, profile: onProfile };
  return (
    <nav className="studio-rooms" aria-label="Studio">
      {roomGroups.map((rooms, index) => (
        <Fragment key={rooms[0].key}>
          {index > 0 && <i aria-hidden="true" />}
          {rooms.map(room => (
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
        </Fragment>
      ))}
    </nav>
  );
}
