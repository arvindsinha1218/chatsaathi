import { PermissionsAndroid, Platform } from 'react-native';
import { getApps } from '@react-native-firebase/app';
import {
  AuthorizationStatus,
  getInitialNotification,
  getMessaging,
  getToken,
  onMessage,
  onNotificationOpenedApp,
  onTokenRefresh,
  requestPermission,
  type RemoteMessage,
} from '@react-native-firebase/messaging';
import { api } from './api';
import { readPref, savePref } from './storage';

/**
 * Push notifications through Firebase Cloud Messaging: new customer messages the AI won't answer,
 * handovers and new leads. The app asks permission, gets the FCM token and registers it with the
 * backend, which sends through the FCM HTTP v1 API.
 */

export type PushStatus =
  | 'enabled'
  | 'disabled'        // the user switched notifications off in the app
  | 'denied'          // permission refused in system settings
  | 'unsupported'
  | 'not-configured'  // no google-services.json in this build
  | 'error';

export type PushMessage = RemoteMessage;

const TOKEN_KEY = 'pushToken';
const ENABLED_KEY = 'pushEnabled';

/** Firebase is only initialised when the build contains google-services.json. */
export function pushConfigured(): boolean {
  try {
    return getApps().length > 0;
  } catch {
    return false;
  }
}

export async function isPushEnabled(): Promise<boolean> {
  return (await readPref(ENABLED_KEY)) !== 'false';
}

async function askPermission(prompt: boolean): Promise<boolean> {
  if (Platform.OS === 'android') {
    if (Number(Platform.Version) < 33) return true; // no runtime permission before Android 13
    const perm = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
    if (await PermissionsAndroid.check(perm)) return true;
    if (!prompt) return false;
    return (await PermissionsAndroid.request(perm)) === PermissionsAndroid.RESULTS.GRANTED;
  }
  if (Platform.OS === 'ios') {
    const status = await requestPermission(getMessaging());
    return status === AuthorizationStatus.AUTHORIZED || status === AuthorizationStatus.PROVISIONAL;
  }
  return false;
}

async function sendToken(token: string) {
  await api('/devices/push', { method: 'POST', body: { token, platform: Platform.OS } });
  await savePref(TOKEN_KEY, token);
}

/**
 * Registers this phone for the signed-in user. Safe to call on every launch: the server upserts the token.
 * Pass prompt=false to register only if permission was already granted (no system dialog).
 */
export async function registerForPush(prompt = true): Promise<PushStatus> {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return 'unsupported';
  if (!(await isPushEnabled())) return 'disabled';
  if (!pushConfigured()) return 'not-configured';
  try {
    if (!(await askPermission(prompt))) return 'denied';
    await sendToken(await getToken(getMessaging()));
    return 'enabled';
  } catch (e) {
    console.warn('Push registration failed', e);
    return 'error';
  }
}

/** Removes this phone from the user's devices (sign-out, or notifications switched off). */
export async function unregisterPush(): Promise<void> {
  const token = await readPref(TOKEN_KEY);
  if (!token) return;
  try {
    await api('/devices/push/remove', { method: 'POST', body: { token } });
  } catch {
    // already signed out or offline: the server drops dead tokens when FCM reports them
  }
  await savePref(TOKEN_KEY, null);
}

export async function setPushEnabled(on: boolean): Promise<PushStatus> {
  await savePref(ENABLED_KEY, on ? 'true' : 'false');
  if (!on) {
    await unregisterPush();
    return 'disabled';
  }
  return registerForPush(true);
}

/**
 * Wires up tap handling and token refresh. Returns an unsubscribe function.
 * onOpen: a notification was tapped (app in background, or it launched the app).
 * onForeground: a message arrived while the app is open (Android does not show those itself).
 */
export function listenForPush(onOpen: (m: PushMessage) => void, onForeground: (m: PushMessage) => void): () => void {
  if (!pushConfigured()) return () => undefined;
  const messaging = getMessaging();
  getInitialNotification(messaging).then((m) => m && onOpen(m)).catch(() => undefined);
  const subs = [
    onNotificationOpenedApp(messaging, onOpen),
    onMessage(messaging, onForeground),
    onTokenRefresh(messaging, async (token) => {
      if (await isPushEnabled()) sendToken(token).catch(() => undefined);
    }),
  ];
  return () => subs.forEach((u) => u());
}

export type PushTarget = { screen: 'Conversation'; id: string } | { screen: 'Leads' } | { screen: 'Referrals' } | null;

/** Where a tapped notification should open. */
export function targetFor(data: Record<string, unknown> | undefined): PushTarget {
  if (!data) return null;
  if (data.type === 'conversation' && typeof data.conversationId === 'string') return { screen: 'Conversation', id: data.conversationId };
  if (data.type === 'lead') return { screen: 'Leads' };
  if (data.type === 'referral') return { screen: 'Referrals' };
  return null;
}
