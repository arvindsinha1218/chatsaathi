/**
 * @format
 */

import { AppRegistry } from 'react-native';
import { getApps } from '@react-native-firebase/app';
import { getMessaging, setBackgroundMessageHandler } from '@react-native-firebase/messaging';
import App from './App';
import { name as appName } from './app.json';

// Notifications received in the background are shown by Android itself; nothing else to do here,
// but Firebase expects a handler to be registered before the app starts.
if (getApps().length > 0) {
  setBackgroundMessageHandler(getMessaging(), async () => undefined);
}

AppRegistry.registerComponent(appName, () => App);
