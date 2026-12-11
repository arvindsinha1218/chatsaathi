import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, AppState, KeyboardAvoidingView, Linking, Platform, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { api, type ConnectInfo, type WhatsAppAccount } from '../lib/api';
import { useAuth } from '../lib/auth';
import { openInAppBrowser } from '../lib/inAppBrowser';
import { colors } from '../lib/theme';
import { CONNECT_WEB_URL } from '../config';
import QuickConnectCard, { type QuickConnectResult } from '../components/QuickConnectCard';
import { Badge, Button, Card, Empty, ErrorNote, Field, SectionTitle, SuccessNote, styles } from '../components/ui';

type ConnectForm = { wabaId: string; phoneNumberId: string; accessToken: string };

/** Same checks as the web form: catches autofill and "phone number instead of its ID" before calling Meta. */
function checkForm(f: ConnectForm): string | null {
  const ids: [string, string][] = [['WhatsApp Business Account ID', f.wabaId.trim()], ['Phone number ID', f.phoneNumberId.trim()]];
  for (const [label, v] of ids) {
    if (v.includes('@')) return `${label} contains an email address. Copy the numeric ID from WhatsApp Manager instead.`;
    if (!/^\d{12,20}$/.test(v)) return `${label} should be a numeric ID of 12 to 20 digits from WhatsApp Manager${label === 'Phone number ID' ? ', not the phone number itself' : ''}.`;
  }
  const t = f.accessToken.trim();
  if (t.length < 50 || /\s/.test(t)) return 'The access token looks too short. Meta system user tokens start with "EAA" and are usually more than 150 characters.';
  return null;
}

const SELF_SERVICE_STEPS = [
  'Tap Connect with Facebook. A secure Meta page opens inside the app; you stay signed in to ChatSaathi.',
  'Log in with the Facebook account that manages your business and pick or create a WhatsApp Business account.',
  'Enter your business phone number and confirm it with the code WhatsApp sends.',
  'You come back here and the number appears. ChatSaathi starts answering.',
];

export default function WhatsAppScreen() {
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const [info, setInfo] = useState<ConnectInfo | null>(null);
  const [accounts, setAccounts] = useState<WhatsAppAccount[]>([]);
  const [form, setForm] = useState<ConnectForm>({ wabaId: '', phoneNumberId: '', accessToken: '' });
  const [showManual, setShowManual] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [i, a] = await Promise.all([api<ConnectInfo>('/whatsapp/connect'), api<WhatsAppAccount[]>('/whatsapp/accounts')]);
      setInfo(i);
      setAccounts(a);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Back from Connect with Facebook: the web page opens chatsaathi://whatsapp, or the user closes the sheet.
  // Either way, reload so a newly connected number shows up.
  useEffect(() => {
    const onUrl = ({ url }: { url: string }) => {
      if (!url.startsWith('chatsaathi://whatsapp')) return;
      if (url.includes('connected=1')) setNotice('Number connected. ChatSaathi now answers WhatsApp messages on it.');
      load();
    };
    const linkSub = Linking.addEventListener('url', onUrl);
    const appSub = AppState.addEventListener('change', (state) => { if (state === 'active') load(); });
    return () => { linkSub.remove(); appSub.remove(); };
  }, [load]);

  const [opening, setOpening] = useState(false);
  /** Gets a single-use sign-in link from the server and opens the web connect page with it (no second login). */
  const openFacebookConnect = async () => {
    setError(null);
    setNotice(null);
    setOpening(true);
    try {
      const { token } = await api<{ token: string; expiresIn: number }>('/auth/mobile/handoff', { method: 'POST' });
      // The token goes in the #fragment so it is never sent to a server or written to logs.
      await openInAppBrowser(`${CONNECT_WEB_URL}/m/connect#t=${encodeURIComponent(token)}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOpening(false);
    }
  };

  const connect = async () => {
    setError(null);
    setNotice(null);
    const problem = checkForm(form);
    if (problem) return setError(problem);
    setBusy(true);
    try {
      const acc = await api<WhatsAppAccount>('/whatsapp/accounts', {
        method: 'POST',
        body: { wabaId: form.wabaId.trim(), phoneNumberId: form.phoneNumberId.trim(), accessToken: form.accessToken.trim() },
      });
      setNotice(`Connected ${acc.displayPhoneNumber ?? acc.phoneNumberId}.`);
      setForm({ wabaId: '', phoneNumberId: '', accessToken: '' });
      setShowManual(false);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const disconnect = (a: WhatsAppAccount) =>
    Alert.alert('Disconnect this number?', `${a.displayPhoneNumber ?? a.phoneNumberId} will stop getting AI replies and its stored token is discarded.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Disconnect', style: 'destructive', onPress: async () => {
          try {
            await api('/whatsapp/disconnect', { method: 'POST', body: { accountId: a.id } });
            setNotice('Number disconnected. The stored token was discarded.');
            await load();
          } catch (e) {
            setError((e as Error).message);
          }
        },
      },
    ]);

  const quickConnected = (r: QuickConnectResult) => {
    const number = r.account.displayPhoneNumber ?? r.account.phoneNumberId;
    setError(null);
    setNotice([`Connected ${number}. ChatSaathi will now answer messages on this number.`,
      r.registrationPin ? `Two-step verification PIN: ${r.registrationPin} (save it somewhere safe).` : '', ...r.warnings].filter(Boolean).join(' '));
    load();
  };

  const active = accounts.filter((a) => a.status === 'ACTIVE');
  const selfService = !!info?.embeddedSignupAvailable;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <ErrorNote message={error} />
        <SuccessNote message={notice} />

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 20, padding: 18, backgroundColor: active.length ? colors.brand : colors.card, borderWidth: active.length ? 0 : 1, borderColor: colors.border, borderStyle: active.length ? 'solid' : 'dashed' }}>
          <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: active.length ? 'rgba(255,255,255,0.18)' : colors.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="logo-whatsapp" size={26} color={active.length ? '#fff' : colors.brand} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: active.length ? '#fff' : colors.ink }}>
              {active.length ? 'Your assistant is live on WhatsApp' : 'No number connected yet'}
            </Text>
            <Text style={{ marginTop: 2, fontSize: 13, color: active.length ? '#c8efdd' : colors.inkMuted }}>
              {active.length ? `${active.length} active number${active.length > 1 ? 's' : ''}. Incoming messages are answered automatically.` : 'Connect a WhatsApp Business number to start answering customers.'}
            </Text>
          </View>
        </View>

        <Text style={{ fontSize: 17, fontWeight: '800', color: colors.ink, marginTop: 4 }}>Connected numbers</Text>
        {accounts.length === 0 ? (
          <Card><Empty icon="phone-portrait-outline" title="No numbers yet" text="Numbers you connect appear here with their status." /></Card>
        ) : (
          accounts.map((a) => (
            <Card key={a.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="phone-portrait-outline" size={20} color={colors.brand} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ fontWeight: '700', color: colors.ink }}>{a.displayPhoneNumber ?? a.phoneNumberId}</Text>
                <Text style={{ fontSize: 12, color: colors.inkMuted }} numberOfLines={1}>
                  {a.onboardingMethod === 'EMBEDDED_SIGNUP' ? 'Connected with Facebook' : a.onboardingMethod === 'QUICK_CONNECT' ? 'Connected with OTP' : 'Connected manually'} · ID {a.phoneNumberId}
                </Text>
                <Badge status={a.status} />
              </View>
              {isOwner && a.status === 'ACTIVE' && (
                <Pressable onPress={() => disconnect(a)} hitSlop={8} accessibilityLabel="Disconnect" style={{ padding: 6 }}>
                  <Ionicons name="unlink-outline" size={22} color={colors.danger} />
                </Pressable>
              )}
            </Card>
          ))
        )}

        {isOwner && info?.quickConnectAvailable && <QuickConnectCard defaultName={user?.tenantName ?? ''} onConnected={quickConnected} />}

        {isOwner && (
          <Card style={{ gap: 12 }}>
            <SectionTitle title={info?.quickConnectAvailable ? 'Or connect with Facebook' : 'Connect a number'}
              text={selfService
                ? 'Takes about 3 minutes. Meta’s secure page opens inside the app and brings you back here when done.'
                : 'One-click Connect with Facebook appears once ChatSaathi’s Meta app is approved. Until then, connect with IDs and a token, or ask our team.'} />
            {selfService && (
              <>
                {SELF_SERVICE_STEPS.map((s, i) => (
                  <View key={s} style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ fontSize: 12, fontWeight: '800', color: colors.brand }}>{i + 1}</Text>
                    </View>
                    <Text style={{ flex: 1, color: colors.inkMuted, fontSize: 14 }}>{s}</Text>
                  </View>
                ))}
                <Pressable onPress={openFacebookConnect} disabled={opening} accessibilityRole="button"
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#1877F2', borderRadius: 12, paddingVertical: 13, opacity: opening ? 0.7 : 1 }}>
                  {opening ? <ActivityIndicator color="#fff" /> : <Ionicons name="logo-facebook" size={18} color="#fff" />}
                  <Text style={{ color: '#fff', fontWeight: '700' }}>Connect with Facebook</Text>
                </Pressable>
              </>
            )}
            {!showManual ? (
              <Pressable onPress={() => setShowManual(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} hitSlop={6}>
                <Ionicons name="construct-outline" size={16} color={colors.inkMuted} />
                <Text style={{ color: colors.inkMuted, fontWeight: '600' }}>{selfService ? 'Advanced: connect with IDs and a token' : 'Connect with IDs and a token'}</Text>
              </Pressable>
            ) : (
              <View style={{ gap: 12 }}>
                <Text style={[styles.muted, { fontSize: 13 }]}>Enter the details from Meta Business Manager. We check them with Meta before saving.</Text>
                <Field label="WhatsApp Business Account ID" value={form.wabaId} onChangeText={(v) => setForm({ ...form, wabaId: v })}
                  keyboardType="number-pad" autoComplete="off" importantForAutofill="no" placeholder="e.g. 102345678901234" hint="WhatsApp Manager → Account tools." />
                <Field label="Phone number ID" value={form.phoneNumberId} onChangeText={(v) => setForm({ ...form, phoneNumberId: v })}
                  keyboardType="number-pad" autoComplete="off" importantForAutofill="no" placeholder="e.g. 109876543210987" hint="Meta's ID for the number, not the phone number." />
                <Field label="System user access token" value={form.accessToken} onChangeText={(v) => setForm({ ...form, accessToken: v })}
                  secureTextEntry autoComplete="off" importantForAutofill="no" autoCapitalize="none" autoCorrect={false} placeholder="EAA…"
                  hint="Encrypted before it is stored. Never shown again." />
                <Button title={busy ? 'Checking with Meta…' : 'Verify and connect'} onPress={connect} loading={busy} />
              </View>
            )}
          </Card>
        )}
        {!isOwner && <Text style={[styles.muted, { textAlign: 'center' }]}>Only the business owner can connect or disconnect numbers.</Text>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
