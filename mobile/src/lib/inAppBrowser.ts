import { Linking, NativeModules, Platform } from 'react-native';

type InAppBrowserModule = { open(url: string): Promise<boolean> };

/**
 * Opens a web page on top of the app: a Chrome Custom Tab on Android (InAppBrowserModule.kt), the browser
 * elsewhere. Used for Connect with Facebook, which Meta only offers as a web page.
 */
export async function openInAppBrowser(url: string): Promise<void> {
  const native: InAppBrowserModule | undefined = NativeModules.InAppBrowser;
  if (Platform.OS === 'android' && native) {
    await native.open(url);
    return;
  }
  await Linking.openURL(url);
}
