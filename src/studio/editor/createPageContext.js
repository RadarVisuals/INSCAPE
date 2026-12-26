import { createContext } from 'react';

// How the editor makes a new scape as a page behind a cell of the Profile page,
// and opens it: (cellId, name, artwork) => void. With an artwork the page starts
// with that work, which its tile then shows.
export const CreatePage = createContext(null);
