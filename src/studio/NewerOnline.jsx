import { LANDING_ID } from './saving/domain/compositionCollection.js';
import { PROFILE_DETAILS } from '../publication/domain/onlineBasis.js';
import UseOnlineVersion from './UseOnlineVersion.jsx';

const listed = names => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

// What happens to work of your own when the online version takes its place.
export function onlineWarning(ids, edited) {
  const own = ids.filter(id => edited.includes(id));
  const scapes = own.filter(id => id !== PROFILE_DETAILS).length;
  return [
    scapes > 0 && `${scapes > 1 ? 'The versions' : 'The version'} on this device ${scapes > 1 ? 'stay' : 'stays'} in Scapes as a copy.`,
    own.includes(PROFILE_DETAILS) && 'Your profile details and Keeper on this device are replaced.',
  ].filter(Boolean).join(' ') || null;
}

// Said in every room of the Studio, before the maker goes on with an old version.
export default function NewerOnline({ comparison, scapes, onUse }) {
  const ids = Object.keys(comparison.held).filter(id => comparison.held[id] === 'newer');
  if (!ids.length) return null;
  const nameOf = id => id === PROFILE_DETAILS ? 'your profile details'
    : id === LANDING_ID ? 'your Profile page' : `“${scapes.find(scape => scape.id === id)?.name}”`;
  return <div role="status" className="visitor-notice">
    There is a newer version online of {listed(ids.map(nameOf))}, published from another browser or computer.{' '}
    <UseOnlineVersion label={ids.length > 1 ? 'Use the online versions' : undefined}
      warning={onlineWarning(ids, comparison.edited)} onUse={() => onUse(ids)} />
  </div>;
}
