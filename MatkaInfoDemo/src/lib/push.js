import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { api } from './api';

// Push needs a development/production build with an EAS projectId (Expo Go on Android cannot receive remote push).
let Notifications = null;
let Device = null;
if (Platform.OS !== 'web') {
  try {
    Notifications = require('expo-notifications');
    Device = require('expo-device');
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
    });
  } catch { Notifications = null; }
}

export const pushSupported = () => !!Notifications;

export async function pushStatus() {
  if (!Notifications) return 'unsupported';
  try { return (await Notifications.getPermissionsAsync()).status; } catch { return 'unsupported'; }
}

/** Asks permission (if `ask`) and registers this device's Expo push token with the server. */
export async function registerPush({ ask = false } = {}) {
  if (!Notifications || !Device?.isDevice) return { ok: false, reason: 'Push notifications need a real phone.' };
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', { name: 'Results & announcements', importance: Notifications.AndroidImportance.HIGH, vibrationPattern: [0, 200, 120, 200], lightColor: '#FF8A00' });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted' && ask) status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return { ok: false, reason: 'Notification permission is off. Enable it in phone settings.' };
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return { ok: false, reason: 'Push is enabled after the app is built with EAS.' };
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    await api('/me/push-token', { method: 'POST', body: { token: data } });
    return { ok: true, token: data };
  } catch (e) {
    return { ok: false, reason: e?.message || 'Could not enable push notifications.' };
  }
}

/** Calls `fn(data)` when the user taps a push notification. Returns an unsubscribe function. */
export function onNotificationTap(fn) {
  if (!Notifications) return () => {};
  const sub = Notifications.addNotificationResponseReceivedListener((r) => fn(r?.notification?.request?.content?.data || {}));
  return () => sub.remove();
}
