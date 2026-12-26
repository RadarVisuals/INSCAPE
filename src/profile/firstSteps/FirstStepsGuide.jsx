import { useSyncExternalStore } from 'react';
import { defaultStudioRoom, overviewRoomOpeners, publishFromEditor, studioOverviewRoom, subscribeStudioRoom } from '../../studio/studioRoom.js';
import { useSmallScreen } from '../../studio/editor/StudioSmallScreen.jsx';
import { LANDING_ID } from '../../studio/saving/domain/compositionCollection.js';
import FirstSteps from './FirstSteps.jsx';
import { useFirstStepsState } from './firstStepsState.js';

const placeOf = destination => {
  if (destination.kind !== 'studio') return 'outside';
  if (!destination.worksEditorId) return 'studio';
  return destination.worksEditorId === LANDING_ID ? 'page' : 'scape';
};

// Shows the first steps to a maker on their own profile: by itself until a
// page is published, and afterwards when they ask for it in Help.
export default function FirstStepsGuide({ destination, section, unpublished, navigation, ownerDestinations, onPublish }) {
  const { hidden, asked } = useFirstStepsState();
  const small = useSmallScreen();
  const room = useSyncExternalStore(subscribeStudioRoom, studioOverviewRoom);
  const onProfile = section === 'Profile' && !destination.target;
  // The Start page of Studio already says where to begin.
  const onStart = placeOf(destination) === 'studio'
    && defaultStudioRoom(room, !unpublished) === 'start';
  const inStudio = destination.kind === 'studio' && !small && !onStart;
  if (!asked && (hidden || !unpublished || !(onProfile || inStudio))) return null;

  // The editor saves its last changes before the maker leaves it.
  const leaveFor = open => async () => {
    const guard = navigation.departureGuard.current;
    if (!guard || (await guard())) open();
  };
  const { address } = destination;
  const openPage = exists => {
    const open = exists
      ? () => navigation.editWork(address, LANDING_ID)
      : overviewRoomOpeners(ownerDestinations.Studio).onProfile;
    return leaveFor(open)();
  };
  // Closing Publish leads back to the editor it was opened from.
  const publish = () => {
    publishFromEditor(destination.worksEditorId);
    onPublish();
  };
  return <FirstSteps profileAddress={address} place={placeOf(destination)}
    onOpenPage={openPage} onPublish={leaveFor(publish)} />;
}
