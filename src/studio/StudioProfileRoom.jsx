import { ScapeCard } from './StudioScapes.jsx';
import StudioProfileDetails from './StudioProfileDetails.jsx';
import StudioLinkedProfiles from './StudioLinkedProfiles.jsx';

// The Profile room on a phone, where the editor does not open: the Profile
// page visitors see first, and the form for the card on it.
export default function StudioProfileRoom({ landing, actions, details }) {
  const thumbnail = landing && <ul className="studio-scapes-grid">
    <ScapeCard scape={landing} actions={actions} selecting={false} selected={false} onToggle={() => {}} />
  </ul>;
  return (
    <section className="studio-scapes" aria-labelledby="studio-profile-heading">
      <div className="studio-scapes-bar">
        <h2 id="studio-profile-heading" className="studio-visually-hidden">Profile page</h2>
        <p className="studio-profile-intro">Your Profile page is the grid visitors see first. Your card on it says who you are.</p>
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
        details.page ? <StudioProfileDetails {...details} side={thumbnail}>
          {details.profileAddress && <StudioLinkedProfiles profileAddress={details.profileAddress} />}
        </StudioProfileDetails> : thumbnail
      ) : (
        <div className="studio-scapes-empty">
          <p>You have no Profile page yet. You make one in Studio on a computer.</p>
        </div>
      )}
    </section>
  );
}
