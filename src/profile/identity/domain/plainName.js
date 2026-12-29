// Invisible characters that turn the reading direction around can make one name
// or link look like another. They stay in what is saved, and never show.
const TURNS_TEXT = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu;
export const plainName = text => String(text ?? '').replace(TURNS_TEXT, '');

// A Universal Profile's own name, with the first four digits of its address as
// LUKSO's apps write it. Anyone may take any name; nobody can pick those digits freely.
export const universalProfileName = (address, name) => `${plainName(name).trim() || 'Unknown name'}#${address.slice(2, 6).toLowerCase()}`;

const WEB_ADDRESS = /(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}/u;

// What a link says. When it names another site than it leads to, that site
// stands behind it.
export function linkLabel(label, url) {
  const text = plainName(label);
  const named = WEB_ADDRESS.exec(text)?.[0].toLowerCase().replace(/^www\./u, '');
  if (!named) return text;
  let host;
  try { host = new URL(url).hostname.replace(/^www\./u, ''); } catch { return text; }
  return !host || host === named || host.endsWith(`.${named}`) ? text : `${text} (${host})`;
}
