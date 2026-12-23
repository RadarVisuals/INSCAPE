import { UserRound } from 'lucide-react';
import ProfileAvatar from '../ProfileAvatar.jsx';
import { useLinkedPersonas } from './LinkedProfiles.jsx';
import { usePersona } from './usePersona.js';
import './personaSwitch.css';

function PersonaButton({ address, onVisit }) {
  const { name, avatarUrl, avatarCandidates } = usePersona(address);
  return <button type="button" className="persona-switch" aria-label={`Also ${name}: go to this profile`}
    title={`The same maker, as ${name}`} onClick={onVisit}>
    <span className="persona-switch-picture"><ProfileAvatar candidates={avatarCandidates} url={avatarUrl} alt=""
      fallback={<UserRound size={14} aria-hidden="true" />} /></span>
    <span className="persona-switch-name">also {name}</span>
  </button>;
}

// In the header, beside the name of the profile on show: the same
// maker's other profiles, each one press away.
export default function PersonaSwitch({ address }) {
  const linked = useLinkedPersonas(address);
  if (!linked) return null;
  const others = linked.personas.slice(1);
  return <span className="persona-switches" data-many={others.length > 1 || undefined}>
    {others.map(other => <PersonaButton key={other} address={other} onVisit={() => linked.visit(other)} />)}
  </span>;
}
