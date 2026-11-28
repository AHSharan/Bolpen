import { deleteDB } from 'idb';
import { navigate } from '../router';

/** Clears everything Bolpen stored in this browser and goes back home. */
export async function resetDemo() {
  for (const k of Object.keys(localStorage)) if (k.startsWith('bolpen.')) localStorage.removeItem(k);
  try {
    await deleteDB('bolpen');
  } catch {
    /* nothing stored yet */
  }
  navigate('/', true);
  location.reload();
}
