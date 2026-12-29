const SELECTED_TILE_BAR = '.composition-bento-cell-actions';
const CONTENTS_TAB = '[aria-label="Cell settings"] [id$="-Contents"]';
const ANY_TILE = '[data-editor-cell-surface]';

// What makers ask most. `words` are other ways to ask it, for the search.
// `showAt` lists where to point in an open page, the best place first; the
// last one is the first move when nothing is selected yet.
export const HELP_ANSWERS = [
  {
    id: 'slides',
    question: 'How do I put several works in one tile, to swipe through?',
    answer: 'Select the tile, open Contents on the right and click Add slide. Each slide holds its own work.',
    words: 'swipe carousel slideshow multiple images album more series collection',
    showAt: [CONTENTS_TAB, ANY_TILE],
  },
  {
    id: 'link-slides',
    question: 'How do I make tiles swipe together?',
    answer: 'Give a tile slides first. Then open Contents and choose the other tile at “Link swiping with”.',
    words: 'link linked sync same time connect carousel',
    showAt: [CONTENTS_TAB, ANY_TILE],
  },
  {
    id: 'text',
    question: 'How do I write text in a tile?',
    answer: 'Select the tile and click the T in the bar above it. Then type. On your card you click the text itself.',
    words: 'type words title caption font letters',
    showAt: [`${SELECTED_TILE_BAR} [aria-label="+ Text"]`, ANY_TILE],
  },
  {
    id: 'tiles',
    question: 'How do I make a tile bigger, split it or remove it?',
    answer: 'Select the tile. Drag its edge to resize it, or split it with the bar above it. To remove one, merge it with its neighbour: on the right, open More, then Structure.',
    words: 'resize size smaller cell grid layout delete merge columns rows',
    showAt: [`${SELECTED_TILE_BAR} [aria-label="Split into columns"]`, ANY_TILE],
  },
  {
    id: 'visitor',
    question: 'How do I see my page as a visitor?',
    answer: 'Click the play button at the top right. Nothing goes online.',
    words: 'preview look test view play',
    showAt: ['.editor-menu-bar [aria-label="Preview"]'],
  },
  {
    id: 'share',
    question: 'How do I send my page to someone?',
    answer: 'Publish it first. The Publish window shows the address of your page, with Copy link. The link stays the same when you publish again.',
    words: 'share link url address online public publish',
    showAt: ['.editor-publish-button'],
  },
  {
    id: 'backup',
    question: 'How do I go on with my work on another computer?',
    answer: 'What you make is saved only on this computer. Open the inscape menu, then Backup, and download the file. Restore it in the same place on the other computer.',
    words: 'save saved locally move transfer laptop lost export file device',
    showAt: ['.editor-menu-bar .workspace-brand'],
  },
  {
    id: 'writing',
    question: 'How do I write an article, and can I publish it?',
    answer: 'Open Studio, then Writing, and click New article. Publish at the top right puts it in your Writing, once your Profile page is online.',
    words: 'writing articles story blog essay publishing',
    showAt: [],
  },
  {
    id: 'words',
    question: 'What are a scape, a Profile page, a folder and the Gallery?',
    answer: 'A scape is a page or canvas you make in Studio. Your Profile page is the scape visitors see first. A folder is a tile on it that visitors click to see more works. The Gallery shows all your other published scapes.',
    words: 'meaning difference terms library studio explain',
    showAt: [],
  },
];

const wordsOf = text => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
// Words that say nothing about what is asked.
const FILLER = new Set(wordsOf('how do does i a an the my to in on of is are can what where it and'));

function score(entry, asked) {
  const question = wordsOf(`${entry.question} ${entry.words}`);
  const answer = wordsOf(entry.answer);
  const found = (words, word) => words.some(item => item.startsWith(word));
  return asked.reduce((sum, word) => sum + (found(question, word) ? 2 : found(answer, word) ? 1 : 0), 0);
}

// The answers that fit a search, best first; all of them without one.
export function searchHelp(query) {
  const typed = wordsOf(query);
  const meaningful = typed.filter(word => !FILLER.has(word));
  const asked = meaningful.length ? meaningful : typed;
  if (!asked.length) return HELP_ANSWERS;
  return HELP_ANSWERS.map(entry => ({ entry, points: score(entry, asked) }))
    .filter(({ points }) => points > 0)
    .sort((a, b) => b.points - a.points)
    .map(({ entry }) => entry);
}
