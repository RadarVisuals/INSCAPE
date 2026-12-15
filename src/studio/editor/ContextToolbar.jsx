import { createContext, useContext } from 'react';

const Target = createContext(null);
// The module whose tools are open. Module windows read it to know whether they
// belong to the current selection.
export function ContextToolbarProvider({ target, children }) {
  return <Target.Provider value={target}>{children}</Target.Provider>;
}
export const useContextToolTarget = () => useContext(Target);
