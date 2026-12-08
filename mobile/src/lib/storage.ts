import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// The refresh token lives in the Keychain (iOS) or Keystore-backed storage (Android).
// expo-secure-store has no web support, so the web preview falls back to localStorage.
const KEY = 'chatsaathi.refreshToken';

export async function saveRefreshToken(token: string) {
  if (Platform.OS === 'web') {
    try { localStorage.setItem(KEY, token); } catch { /* storage unavailable */ }
    return;
  }
  await SecureStore.setItemAsync(KEY, token);
}

export async function readRefreshToken(): Promise<string | null> {
  if (Platform.OS === 'web') {
    try { return localStorage.getItem(KEY); } catch { return null; }
  }
  return SecureStore.getItemAsync(KEY);
}

export async function clearRefreshToken() {
  if (Platform.OS === 'web') {
    try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
    return;
  }
  await SecureStore.deleteItemAsync(KEY);
}
