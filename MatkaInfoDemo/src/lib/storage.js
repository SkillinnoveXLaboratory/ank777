import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// SecureStore on phones; localStorage when running in a browser.
const web = Platform.OS === 'web';

export async function getItem(key) {
  try { return web ? globalThis.localStorage?.getItem(key) ?? null : await SecureStore.getItemAsync(key); } catch { return null; }
}
export async function setItem(key, value) {
  try { if (web) globalThis.localStorage?.setItem(key, value); else await SecureStore.setItemAsync(key, value); } catch { /* ignore */ }
}
export async function removeItem(key) {
  try { if (web) globalThis.localStorage?.removeItem(key); else await SecureStore.deleteItemAsync(key); } catch { /* ignore */ }
}
