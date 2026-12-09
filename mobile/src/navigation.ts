import { createNavigationContainerRef, useNavigation, type NavigatorScreenParams } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

export type TabParams = {
  Home: undefined;
  Inbox: undefined;
  Leads: undefined;
  Knowledge: undefined;
  More: undefined;
};

export type RootParams = {
  Tabs: NavigatorScreenParams<TabParams> | undefined;
  Conversation: { id: string };
  Assistant: undefined;
  Settings: undefined;
  WhatsApp: undefined;
  Billing: undefined;
  Account: undefined;
  Referrals: undefined;
  Login: undefined;
  SignUp: undefined;
};

export type AppNavigation = NativeStackNavigationProp<RootParams>;

export const useAppNavigation = () => useNavigation<AppNavigation>();

/** Used outside screens, e.g. when a push notification is tapped. */
export const navigationRef = createNavigationContainerRef<RootParams>();
