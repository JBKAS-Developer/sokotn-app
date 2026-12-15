import { createContext, useContext } from 'react';

// État et actions de l'application, partagés avec les pages.
export const AppContext = createContext(null);

export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp doit être utilisé dans AppContext.Provider.');
  return value;
}
