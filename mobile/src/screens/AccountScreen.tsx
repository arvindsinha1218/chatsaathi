import { useEffect, useState } from 'react';
import { Alert, Linking, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { version } from '../../package.json';
import { api } from '../lib/api';
import { DELETE_ACCOUNT_URL, PRIVACY_URL } from '../config';
import { useAuth } from '../lib/auth';
import { colors } from '../lib/theme';
import { isPushEnabled, setPushEnabled, type PushStatus } from '../lib/push';
import { Avatar, Button, Card, ErrorNote, MenuRow, styles } from '../components/ui';

export default function Account() {
  const { user, signIn, signOut } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pushOn, setPushOn] = useState(true);
  const [pushStatus, setPushStatus] = useState<PushStatus | null>(null);

  useEffect(() => {
    isPushEnabled().then(setPushOn);
  }, []);

  const togglePush = async (on: boolean) => {
    setPushOn(on);
    const status = await setPushEnabled(on);
    setPushStatus(status);
    if (status === 'denied') {
      Alert.alert('Notifications are blocked', 'Allow notifications for ChatSaathi in your phone settings.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open settings', onPress: () => Linking.openSettings() },
      ]);
    }
  };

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

      <Card style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: colors.ink }}>Notifications</Text>
            <Text style={styles.muted}>New leads, handovers and customer messages waiting for your team.</Text>
          </View>
          <Switch
            value={pushOn}
            onValueChange={togglePush}
            trackColor={{ true: colors.brand, false: colors.border }}
            thumbColor="#ffffff"
          />
        </View>
        {pushStatus && PUSH_NOTE[pushStatus] && <Text style={{ fontSize: 12, color: colors.inkMuted }}>{PUSH_NOTE[pushStatus]}</Text>}
      </Card>


      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <MenuRow icon="shield-checkmark-outline" title="Privacy policy" subtitle="What we collect and your rights" onPress={() => Linking.openURL(PRIVACY_URL)} />
      </Card>

      <Button title="Log out" icon="log-out-outline" onPress={confirmSignOut} variant="danger" />

      <DeleteAccountCard />
      <Text style={{ textAlign: 'center', fontSize: 12, color: colors.inkMuted }}>ChatSaathi {version}</Text>
    </ScrollView>
  );
}

/** Self-service deletion (Google Play / DPDP). The owner deletes the whole business; others only their login. */
function DeleteAccountCard() {
  const { user, signOut } = useAuth();
  const owner = user?.role === 'OWNER';
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await api('/account/delete', { method: 'POST', body: { password } });
      await signOut();
      Alert.alert('Account deleted', owner ? 'Your business and its data have been deleted.' : 'Your login has been deleted.');
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const confirmDelete = () => {
    if (!password) return setError('Enter your password.');
    Alert.alert(
      owner ? 'Delete business permanently?' : 'Delete your login?',
      owner
        ? `All of ${user?.tenantName}'s conversations, contacts, leads, knowledge base, WhatsApp connection and team logins will be deleted. This cannot be undone.`
        : 'Your login will be deleted. This cannot be undone.',
      [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: remove }],
    );
  };

  return (
    <Card style={{ gap: 10, borderColor: '#fecaca' }}>
      <Text style={{ fontSize: 16, fontWeight: '700', color: colors.danger }}>Delete account</Text>
      <Text style={styles.muted}>
        {owner
          ? 'Permanently deletes your business and everything in it, including conversations, contacts, leads, the knowledge base and team logins.'
          : 'Permanently deletes your login. The business keeps its data.'}
      </Text>
      <Text style={{ color: colors.brand, fontWeight: '700' }} onPress={() => Linking.openURL(DELETE_ACCOUNT_URL)}>What gets deleted</Text>
      {!open ? (
        <Button title="Delete my account…" variant="danger" onPress={() => setOpen(true)} />
      ) : (
        <>
          <ErrorNote message={error} />
          <View>
            <Text style={styles.label}>Your password</Text>
            <TextInput style={styles.input} secureTextEntry value={password} onChangeText={setPassword} textContentType="password" />
          </View>
          <Button title={owner ? 'Delete business permanently' : 'Delete my login permanently'} variant="danger" icon="trash-outline" onPress={confirmDelete} loading={busy} />
          <Button title="Cancel" variant="secondary" onPress={() => { setOpen(false); setPassword(''); setError(null); }} />
        </>
      )}
    </Card>
  );
}

const PUSH_NOTE: Partial<Record<PushStatus, string>> = {
  enabled: 'This phone will get notifications.',
  disabled: 'Notifications are off on this phone.',
  denied: 'Notifications are blocked in your phone settings.',
  unsupported: 'Push notifications are not available on this device.',
  'not-configured': 'This build has no Firebase setup yet (google-services.json), so push is unavailable.',
  error: 'Could not turn on notifications. Check your connection and try again.',
};
