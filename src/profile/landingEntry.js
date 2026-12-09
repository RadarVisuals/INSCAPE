// The first published scape whose bento holds the profile card is the landing.
export function landingEntry(snapshot) {
  return snapshot?.entries.find(entry => entry.draft.cells?.some(cell => cell.profileCard)) || null;
}
