import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState } from 'react-native';

// After this long in the background, a downloaded update is applied when the app comes back.
const RELOAD_AFTER_MS = 10 * 60 * 1000;

/**
 * Over-the-air updates (Expo Updates). The app checks for a new version each time it starts and loads it
 * on the next start. It also checks whenever it comes back to the front; if it was away for a while, a new
 * version is applied straight away, so people don't wait for a full restart. Short trips away (to copy a
 * code, say) never reload the app.
 */
export function AppUpdates() {
  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;
    let leftAt = 0;
    let busy = false;
    const sub = AppState.addEventListener('change', async (state) => {
      if (state !== 'active') {
        if (!leftAt) leftAt = Date.now();
        return;
      }
      const away = leftAt ? Date.now() - leftAt : 0;
      leftAt = 0;
      if (busy) return;
      busy = true;
      try {
        const check = await Updates.checkForUpdateAsync();
        if (!check.isAvailable) return;
        const fetched = await Updates.fetchUpdateAsync();
        if (fetched.isNew && away >= RELOAD_AFTER_MS) await Updates.reloadAsync();
      } catch {
        // Offline or the update server is unreachable: try again next time.
      } finally {
        busy = false;
      }
    });
    return () => sub.remove();
  }, []);
  return null;
}
