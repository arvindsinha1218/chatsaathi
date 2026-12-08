import { useState } from 'react';
import { Alert, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import Constants from 'expo-constants';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { colors } from '@/lib/theme';
import { Avatar, Button, Card, ErrorNote, styles } from '@/components/ui';

export default function Account() {
  const { user, signIn, signOut } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const changePassword = async () => {
    setError(null);
    setDone(false);
    if (next.length < 8) return setError('Choose a new password of at least 8 characters.');
    setBusy(true);
    try {
      await api('/users/me/password', { method: 'PUT', body: { currentPassword: current, newPassword: next } });
      // The change signs out every session, including this one; sign straight back in.
      if (user) await signIn(user.email, next);
      setCurrent('');
      setNext('');
      setDone(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const confirmSignOut = () => {
    if (Platform.OS === 'web') return void signOut();
    Alert.alert('Log out?', 'You will need to log in again to see your inbox.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: () => signOut() },
    ]);
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Avatar name={user?.name} size={56} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 18, fontWeight: '700', color: colors.ink }}>{user?.name}</Text>
          <Text style={styles.muted} numberOfLines={1}>{user?.email}</Text>
          <Text style={{ marginTop: 2, fontSize: 12, color: colors.inkMuted }}>{user?.tenantName} · {user?.role?.toLowerCase()}</Text>
        </View>
      </Card>

      <Card style={{ gap: 12 }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: colors.ink }}>Change password</Text>
        <ErrorNote message={error} />
        {done && <Text style={{ color: colors.brand }}>Password changed. Other devices have been signed out.</Text>}
        <View>
          <Text style={styles.label}>Current password</Text>
          <TextInput style={styles.input} secureTextEntry value={current} onChangeText={setCurrent} textContentType="password" />
        </View>
        <View>
          <Text style={styles.label}>New password</Text>
          <TextInput style={styles.input} secureTextEntry value={next} onChangeText={setNext} textContentType="newPassword" />
        </View>
        <Button title="Change password" onPress={changePassword} loading={busy} variant="secondary" />
      </Card>

      <Card style={{ gap: 6 }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: colors.ink }}>Business settings</Text>
        <Text style={styles.muted}>Knowledge base uploads, AI settings, WhatsApp connection and billing are managed in the ChatSaathi web app.</Text>
      </Card>

      <Button title="Log out" icon="log-out-outline" onPress={confirmSignOut} variant="danger" />
      <Text style={{ textAlign: 'center', fontSize: 12, color: colors.inkMuted }}>ChatSaathi {Constants.expoConfig?.version ?? ''}</Text>
    </ScrollView>
  );
}
