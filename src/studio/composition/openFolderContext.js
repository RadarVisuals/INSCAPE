import { createContext } from 'react';

// How the editor goes into a folder of the Profile page: (id) => void. The
// browser's back button then leads to the Profile page again.
export const OpenFolder = createContext(null);
