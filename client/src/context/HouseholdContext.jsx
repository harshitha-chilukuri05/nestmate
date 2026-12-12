import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getError } from '../api.js';
import PageLoader from '../components/PageLoader.jsx';
import { useLiveRefresh } from './RealtimeContext.jsx';

const HouseholdContext = createContext(null);
const ReloadHouseholdContext = createContext(() => {});

// Loads the household (name, invite code, members) and shares it with every page.
// It reloads automatically when someone joins or changes their profile.
export function HouseholdProvider({ children }) {
  const [household, setHousehold] = useState(null);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      const { data } = await api.get('/household');
      setHousehold(data.household);
    } catch (err) {
      setError(getError(err));
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  useLiveRefresh(['household'], reload);

  if (error && !household) return <PageLoader error={error} />;
  if (!household) return <PageLoader />;

  return (
    <ReloadHouseholdContext.Provider value={reload}>
      <HouseholdContext.Provider value={household}>{children}</HouseholdContext.Provider>
    </ReloadHouseholdContext.Provider>
  );
}

export const useHousehold = () => useContext(HouseholdContext);
export const useReloadHousehold = () => useContext(ReloadHouseholdContext);
