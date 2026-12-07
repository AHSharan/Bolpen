import { navigate } from '../router';
import { clearAllData } from '../trust/db';

/** Clears everything Bolpen stored in this browser and goes back home. Answer sheets not yet
 *  sent to the centre are kept, and are sent when the internet is back. */
export async function resetDemo() {
  for (const k of Object.keys(localStorage)) if (k.startsWith('bolpen.')) localStorage.removeItem(k);
  try {
    await clearAllData();
  } catch {
    /* nothing stored yet */
  }
  navigate('/', true);
  location.reload();
}
