import { ArticlePicture, DrawingTones, LibraryPicture, PagePicture, ScapePicture } from './StudioStartPictures.jsx';
import './studioStart.css';

const cards = [
  { key: 'profile', name: 'Profile page', text: 'Fill a grid of tiles, each in its own size. Visitors see it first.', Picture: PagePicture },
  { key: 'scapes', name: 'Scapes', text: 'Layer your works, text and colour on one canvas.', Picture: ScapePicture },
  { key: 'writing', name: 'Writing', text: 'Write a story about your work.', Picture: ArticlePicture },
  { key: 'library', name: 'Library', text: 'Pick works from your Universal Profile to use here.', Picture: LibraryPicture },
];

// The Start room: what you can do in Studio, one card for each other room.
export default function StudioStart({ onProfile, onScapes, onWriting, onLibrary }) {
  const open = { profile: onProfile, scapes: onScapes, writing: onWriting, library: onLibrary };
  return (
    <section className="studio-start" aria-labelledby="studio-start-heading">
      <h2 id="studio-start-heading" className="studio-visually-hidden">What do you want to do?</h2>
      <DrawingTones />
      <ul>
        {cards.map(({ key, name: room, text, Picture }) => (
          <li key={key}>
            <button type="button" disabled={!open[key]} onClick={open[key]}>
              <span className="studio-start-picture" aria-hidden="true"><Picture /></span>
              <span className="studio-start-name">{room}</span>
              <span className="studio-start-text">{text}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
