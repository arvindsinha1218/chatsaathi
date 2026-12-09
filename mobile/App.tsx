import { useEffect, useRef, useState } from 'react';
import { Animated, Image, Pressable, StatusBar, Text, View } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { AuthProvider, useAuth } from './src/lib/auth';
import { colors } from './src/lib/theme';
import { listenForPush, registerForPush, targetFor, type PushMessage, type PushTarget } from './src/lib/push';
import { navigationRef, type RootParams, type TabParams } from './src/navigation';
import type { IconName } from './src/components/ui';
import HomeScreen from './src/screens/HomeScreen';
import InboxScreen from './src/screens/InboxScreen';
import LeadsScreen from './src/screens/LeadsScreen';
import AssistantScreen from './src/screens/AssistantScreen';
import AccountScreen from './src/screens/AccountScreen';
import ReferralsScreen from './src/screens/ReferralsScreen';
import ConversationScreen from './src/screens/ConversationScreen';
import LoginScreen from './src/screens/LoginScreen';
import SignUpScreen from './src/screens/SignUpScreen';
import KnowledgeScreen from './src/screens/KnowledgeScreen';
import MoreScreen from './src/screens/MoreScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import WhatsAppScreen from './src/screens/WhatsAppScreen';
import BillingScreen from './src/screens/BillingScreen';

const Stack = createNativeStackNavigator<RootParams>();
const Tab = createBottomTabNavigator<TabParams>();

const theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, primary: colors.brand, background: colors.canvas, card: colors.card, text: colors.ink, border: colors.border } };

const icon = (name: IconName) => ({ color, size }: { color: string; size: number }) => <Ionicons name={name} size={size} color={color} />;

function Tabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: '#8a9a95',
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.card },
        headerTitleStyle: { fontWeight: '700', color: colors.ink },
        sceneStyle: { backgroundColor: colors.canvas },
      }}>
      <Tab.Screen name="Home" component={HomeScreen} options={{ headerShown: false, tabBarIcon: icon('home-outline') }} />
      <Tab.Screen name="Inbox" component={InboxScreen} options={{ tabBarIcon: icon('chatbubbles-outline') }} />
      <Tab.Screen name="Leads" component={LeadsScreen} options={{ tabBarIcon: icon('people-outline') }} />
      <Tab.Screen name="Knowledge" component={KnowledgeScreen} options={{ headerTitle: 'Knowledge base', tabBarIcon: icon('book-outline') }} />
      <Tab.Screen name="More" component={MoreScreen} options={{ tabBarIcon: icon('grid-outline') }} />
    </Tab.Navigator>
  );
}

function open(target: PushTarget) {
  if (!target || !navigationRef.isReady()) return;
  if (target.screen === 'Conversation') navigationRef.navigate('Conversation', { id: target.id });
  else if (target.screen === 'Referrals') navigationRef.navigate('Referrals');
  else navigationRef.navigate('Tabs', { screen: 'Leads' });
}

/** Android doesn't show notifications while the app is open, so show a tappable banner instead. */
function ForegroundBanner({ message, onClose }: { message: PushMessage | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const y = useRef(new Animated.Value(-160)).current;
  useEffect(() => {
    if (!message) return;
    y.setValue(-160);
    Animated.spring(y, { toValue: 0, useNativeDriver: true }).start();
    const t = setTimeout(onClose, 5000);
    return () => clearTimeout(t);
  }, [message, y, onClose]);
  if (!message) return null;
  const n = message.notification;
  return (
    <Animated.View style={{ position: 'absolute', left: 12, right: 12, top: insets.top + 8, transform: [{ translateY: y }] }}>
      <Pressable
        onPress={() => { onClose(); open(targetFor(message.data)); }}
        style={{ flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: colors.inkDark, borderRadius: 14, padding: 14, elevation: 8 }}>
        <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="chatbubble-ellipses" size={18} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#fff', fontWeight: '700' }} numberOfLines={1}>{n?.title}</Text>
          {!!n?.body && <Text style={{ color: '#c9d6d1', marginTop: 2 }} numberOfLines={2}>{n.body}</Text>}
        </View>
      </Pressable>
    </Animated.View>
  );
}

/** Same look as the native launch screen, shown while the saved session is checked. */
function Loading() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.inkDark, alignItems: 'center', justifyContent: 'center' }}>
      <StatusBar barStyle="light-content" />
      <Image source={require('./assets/splash-icon.png')} style={{ width: 180, height: 180 }} />
    </View>
  );
}

function Root() {
  const { user, loading } = useAuth();
  const [banner, setBanner] = useState<PushMessage | null>(null);
  const [navReady, setNavReady] = useState(false);
  const pending = useRef<PushTarget>(null);
  const signedIn = !!user;

  useEffect(() => {
    if (signedIn) registerForPush(true);
  }, [signedIn]);

  useEffect(() => {
    if (!signedIn) return;
    return listenForPush(
      (m) => {
        const t = targetFor(m.data);
        if (navigationRef.isReady()) open(t);
        else pending.current = t; // the tap that launched the app can arrive before navigation is ready
      },
      (m) => setBanner(m),
    );
  }, [signedIn]);

  useEffect(() => {
    if (navReady && pending.current) {
      open(pending.current);
      pending.current = null;
    }
  }, [navReady]);

  if (loading) return <Loading />;
  return (
    <NavigationContainer ref={navigationRef} theme={theme} onReady={() => setNavReady(true)}>
      <StatusBar barStyle="dark-content" />
      <Stack.Navigator screenOptions={{ headerTintColor: colors.ink, headerShadowVisible: false, headerStyle: { backgroundColor: colors.card }, contentStyle: { backgroundColor: colors.canvas } }}>
        {signedIn ? (
          <>
            <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
            <Stack.Screen name="Conversation" component={ConversationScreen} options={{ title: 'Conversation', headerBackTitle: 'Inbox' }} />
            <Stack.Screen name="Assistant" component={AssistantScreen} options={{ title: 'Test your assistant' }} />
            <Stack.Screen name="WhatsApp" component={WhatsAppScreen} options={{ title: 'WhatsApp' }} />
            <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Business & AI' }} />
            <Stack.Screen name="Billing" component={BillingScreen} options={{ title: 'Plans & billing' }} />
            <Stack.Screen name="Account" component={AccountScreen} options={{ title: 'My account' }} />
            <Stack.Screen name="Referrals" component={ReferralsScreen} options={{ title: 'Refer & earn' }} />
          </>
        ) : (
          <>
            <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
            <Stack.Screen name="SignUp" component={SignUpScreen} options={{ headerShown: false, animation: 'slide_from_right' }} />
          </>
        )}
      </Stack.Navigator>
      <ForegroundBanner message={banner} onClose={() => setBanner(null)} />
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <Root />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
