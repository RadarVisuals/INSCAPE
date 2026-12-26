import { emptyBrand } from '../../profile/identity/domain/profileBrand.js';
import { withBrand } from '../../profile/identity/domain/identityEdits.js';
import { hasOwnBranding, shownPageColours } from '../../profile/identity/ownBranding.js';
import PageColourChoice from '../PageColourChoice.jsx';
import StudioLinkedProfiles from '../StudioLinkedProfiles.jsx';
import '../studioScapes.css';
import './profileCardPanel.css';

// What belongs to the whole Profile page and not to a tile: its colours, which
// Studio takes over, and the maker's other profiles.
export default function PageOwnerSettings({ store, disabled, save }) {
  const address = store.getProfileAddress();
  const brand = store.getComposition().identityPresentation.brand || emptyBrand();
  const setColours = colours => save(() => store.editIdentity(identity => withBrand(identity, { colours })));
  // Dragging over the hues is one step to undo.
  const slide = colours => {
    store.beginHistoryGroup();
    setColours(colours);
  };
  const choose = colours => {
    setColours(colours);
    store.endHistoryGroup();
  };
  return <div className="page-owner">
    <fieldset disabled={disabled}><legend>Colours</legend>
      <p>For your page and all of Studio. Visitors see them after you publish.</p>
      <PageColourChoice colours={shownPageColours(address, brand)} free={hasOwnBranding(address)} onChange={choose} onSlide={slide} />
    </fieldset>
    <fieldset disabled={disabled}><legend>Also you</legend>
      <StudioLinkedProfiles profileAddress={address} />
    </fieldset>
  </div>;
}
