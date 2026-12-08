import { createNavigationContainerRef, useNavigation, type NavigatorScreenParams } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

export type TabParams = {
  Home: undefined;
  Inbox: undefined;
  Leads: undefined;
  Assistant: undefined;
  Account: undefined;
};

export type RootParams = {
  Tabs: NavigatorScreenParams<TabParams> | undefined;
  Conversation: { id: string };
  Login: undefined;
};

export type AppNavigation = NativeStackNavigationProp<RootParams>;

export const useAppNavigation = () => useNavigation<AppNavigation>();

/** Used outside screens, e.g. when a push notification is tapped. */
export const navigationRef = createNavigationContainerRef<RootParams>();
