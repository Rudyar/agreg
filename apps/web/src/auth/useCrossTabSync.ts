import { useEffect } from 'react';
import { getUserManager, userStorageKey } from './userManager';

/**
 * When another tab signs out (the stored user disappears), drop the user in
 * this tab too. Token refreshes in other tabs need nothing: the API client
 * reads the stored user on every call.
 */
export function useCrossTabSync() {
  useEffect(() => {
    const key = userStorageKey();
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea !== localStorage) return;
      // key === null means localStorage.clear() in another tab.
      const cleared = event.key === null;
      const userRemoved = event.key === key && event.newValue === null;
      if (cleared || userRemoved) void getUserManager().removeUser();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
    };
  }, []);
}
