import { ChevronRight } from 'lucide-react';
import { emptyBrand } from '../../profile/identity/domain/profileBrand.js';
import { withBrand } from '../../profile/identity/domain/identityEdits.js';
import { hasOwnBranding, shownPageColours } from '../../profile/identity/ownBranding.js';
import PageColourChoice from '../PageColourChoice.jsx';
import StudioLinkedProfiles from '../StudioLinkedProfiles.jsx';
import '../studioScapes.css';
import './profileCardPanel.css';

// The colours of the whole Profile page, which Studio takes over.
export function PageColours({ store, disabled, save }) {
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
  return <fieldset className="page-owner" disabled={disabled}><legend>Colours</legend>
    <p>For your page and all of Studio. Visitors see them after you publish.</p>
    <PageColourChoice colours={shownPageColours(address, brand)} free={hasOwnBranding(address)} onChange={choose} onSlide={slide} />
  </fieldset>;
}

// The maker's other profiles: set once, so out of the way.
export function AlsoYou({ store, disabled }) {
  return <details className="page-owner page-owner-linked">
    <summary>Also you<ChevronRight aria-hidden="true" /></summary>
    <fieldset disabled={disabled} aria-label="Also you">
      <StudioLinkedProfiles profileAddress={store.getProfileAddress()} />
    </fieldset>
  </details>;
}
