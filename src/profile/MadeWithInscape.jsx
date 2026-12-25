import InscapeWordmark from '../app/menus/InscapeWordmark.jsx';
import { hasOwnBranding } from './identity/productionIdentityDossierViewModel.js';
import './madeWithInscape.css';

// Inscape's own small signature under a maker's Profile page, and the way in
// for a visitor who wants a page too.
export default function MadeWithInscape({ address }) {
  if (hasOwnBranding(address)) return null;
  return <a className="made-with-inscape" href="/">Made with <InscapeWordmark label="" /></a>;
}
