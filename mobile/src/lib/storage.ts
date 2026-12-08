import * as Keychain from 'react-native-keychain';

// Everything is kept in the Android Keystore / iOS Keychain via react-native-keychain,
// one "service" per value.
const SERVICE = 'in.chatsaathi.app.';

async function save(key: string, value: string | null) {
  const service = SERVICE + key;
  if (value == null) await Keychain.resetGenericPassword({ service });
  else await Keychain.setGenericPassword(key, value, { service });
}

async function read(key: string): Promise<string | null> {
  try {
    const r = await Keychain.getGenericPassword({ service: SERVICE + key });
    return r ? r.password : null;
  } catch {
    return null;
  }
}

export const saveRefreshToken = (token: string) => save('refreshToken', token);
export const readRefreshToken = () => read('refreshToken');
export const clearRefreshToken = () => save('refreshToken', null);

// Small non-secret preferences (the push token and whether notifications are on).
export const savePref = (key: string, value: string | null) => save('pref.' + key, value);
export const readPref = (key: string) => read('pref.' + key);
