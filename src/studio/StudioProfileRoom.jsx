import { ScapeCard } from './StudioScapes.jsx';
import StudioProfileDetails from './StudioProfileDetails.jsx';
import StudioLinkedProfiles from './StudioLinkedProfiles.jsx';

// What the artist is about to make, each step drawn as a small page. Cells
// sit on the templates' 12 × 8 grid: [column, row, columns, rows, mark].
// `lit` is the cell to follow, `before` where it stood on the page before.
const STEPS = [
  {
    title: 'Your landing',
    text: 'It starts with your profile card, a few words and tiles.',
    cells: [[0, 0, 5, 8], [5, 0, 7, 3], [5, 3, 4, 5, 'lit'], [9, 3, 3, 5]],
  },
  {
    title: 'Add chapters',
    text: 'A tile on your landing opens each one.',
    cells: [[0, 0, 8, 8, 'lit'], [8, 0, 4, 3], [8, 3, 2, 3], [10, 3, 2, 3], [8, 6, 4, 2]],
  },
  {
    title: 'Next page, and move its cells',
    text: 'Visitors see the cells glide to their new place.',
    cells: [[0, 0, 5, 4, 'before'], [0, 4, 5, 4], [5, 0, 7, 8, 'lit']],
  },
];
const UNIT = 10;
const GAP = 2;

function StepPage({ cells }) {
  return (
    <svg className="studio-profile-step-page" viewBox="-4 -4 128 88" aria-hidden="true">
      {cells.map(([column, row, columns, rows, mark]) => (
        <rect key={`${column}:${row}`} data-mark={mark} rx="1.5"
          x={column * UNIT + GAP / 2} y={row * UNIT + GAP / 2}
          width={columns * UNIT - GAP} height={rows * UNIT - GAP} />
      ))}
    </svg>
  );
}

function ProfileSteps() {
  return (
    <ol className="studio-profile-steps">
      {STEPS.map(step => (
        <li key={step.title}>
          <StepPage cells={step.cells} />
          <strong>{step.title}</strong>
          <span>{step.text}</span>
        </li>
      ))}
    </ol>
  );
}

// The Profile room: the Profile page visitors see first, apart from the scapes.
export default function StudioProfileRoom({ landing, actions, canCreate, details }) {
  return (
    <section className="studio-scapes" aria-labelledby="studio-profile-heading">
      <div className="studio-scapes-bar">
        <h2 id="studio-profile-heading" className="studio-visually-hidden">Profile page</h2>
        <p className="studio-profile-intro">
          Your Profile page is what visitors walk through: a landing and the chapters it opens.
          {landing && ' Click the page to edit it.'}
        </p>
        <div className="studio-scapes-tools">
          {landing?.draft && (
            <button type="button" className="studio-quiet-button" disabled={!actions.canPublish}
              title={actions.canPublish ? 'Publish your Profile page' : 'Connect this profile to publish'}
              onClick={() => actions.publish([landing.id])}>
              Publish
            </button>
          )}
        </div>
      </div>
      {landing ? (
        <div className="studio-profile-layout">
          <ul className="studio-scapes-grid">
            <ScapeCard scape={landing} actions={actions} selecting={false} selected={false} onToggle={() => {}} />
          </ul>
          {landing.draft && <div className="studio-profile-panels">
            <StudioProfileDetails {...details} />
            {details.profileAddress && <StudioLinkedProfiles profileAddress={details.profileAddress} />}
          </div>}
        </div>
      ) : (
        <div className="studio-scapes-empty">
          <p>You have no Profile page yet. This is what you will make. Nothing is published until you choose Publish.</p>
          <ProfileSteps />
          <button type="button" className="studio-accent-button" disabled={!canCreate}
            title={canCreate ? undefined : 'This device holds as many scapes as it can. Delete a draft in Scapes to make room.'}
            onClick={actions.createLanding}>
            Make your Profile page
          </button>
        </div>
      )}
    </section>
  );
}
