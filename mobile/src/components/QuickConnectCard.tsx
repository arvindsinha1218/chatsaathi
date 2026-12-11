import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { api, type WhatsAppAccount } from '../lib/api';
import { colors } from '../lib/theme';
import { Button, Card, ErrorNote, Field, SectionTitle, styles } from './ui';

// Quick connect with OTP: number + 6-digit code from WhatsApp, no Facebook login. The number is added to
// ChatSaathi's own WhatsApp Business account (QuickConnectService on the server). Same flow as the web card.

type Method = 'SMS' | 'VOICE';
type Started = { requestId: string; phone: string; method: Method; resendAfterSeconds: number };
export type QuickConnectResult = { account: WhatsAppAccount; registrationPin: string | null; warnings: string[] };

export default function QuickConnectCard({ defaultName, onConnected }: { defaultName: string; onConnected: (r: QuickConnectResult) => void }) {
  const [businessName, setBusinessName] = useState(defaultName);
  const [countryCode, setCountryCode] = useState('91');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [method, setMethod] = useState<Method>('SMS');
  const [started, setStarted] = useState<Started | null>(null);
  const [code, setCode] = useState('');
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const run = async (work: () => Promise<void>) => {
    setError(null);
    setBusy(true);
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const sendCode = () => run(async () => {
    const s = await api<Started>('/whatsapp/quick-connect/start', { method: 'POST', body: { businessName, countryCode, phoneNumber, method } });
    setStarted(s);
    setCode('');
    setWait(s.resendAfterSeconds);
    setInfo(s.method === 'VOICE' ? `WhatsApp is calling ${s.phone} with your code.` : `WhatsApp sent a code by SMS to ${s.phone}.`);
  });

  const resend = (m: Method) => run(async () => {
    if (!started) return;
    const s = await api<Started>('/whatsapp/quick-connect/resend', { method: 'POST', body: { requestId: started.requestId, method: m } });
    setStarted(s);
    setWait(s.resendAfterSeconds);
    setInfo(m === 'VOICE' ? `WhatsApp is calling ${s.phone} with a new code.` : `A new code was sent by SMS to ${s.phone}.`);
  });

  const verify = () => run(async () => {
    if (!started) return;
    const r = await api<QuickConnectResult>('/whatsapp/quick-connect/verify', { method: 'POST', body: { requestId: started.requestId, code } });
    setStarted(null);
    setPhoneNumber('');
    setInfo(null);
    onConnected(r);
  });

  return (
    <Card style={{ gap: 12 }}>
      <SectionTitle title="Quick connect with OTP" text="No Facebook login. Enter your number and the code WhatsApp sends to it." />
      <ErrorNote message={error} />
      {!started ? (
        <>
          <Field label="Business name shown on WhatsApp" value={businessName} onChangeText={setBusinessName} maxLength={100}
            placeholder="e.g. Sharma Coaching Classes" hint="Customers see this name. WhatsApp reviews it, so use your real business name." />
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
            <View style={{ width: 80 }}>
              <Field label="Code" value={`+${countryCode}`} keyboardType="phone-pad" maxLength={5}
                onChangeText={(v) => setCountryCode(v.replace(/\D/g, ''))} />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="WhatsApp business number" value={phoneNumber} onChangeText={setPhoneNumber} keyboardType="phone-pad"
                autoComplete="tel" placeholder="98765 43210" />
            </View>
          </View>
          <Text style={[styles.muted, { fontSize: 12 }]}>
            The number must not be active on the WhatsApp or WhatsApp Business app. If it is, delete that WhatsApp account on the phone first.
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['SMS', 'VOICE'] as const).map((m) => (
              <Pressable key={m} onPress={() => setMethod(m)} accessibilityRole="radio" accessibilityState={{ selected: method === m }}
                style={{ flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, borderRadius: 12, borderWidth: 1,
                  borderColor: method === m ? colors.brand : colors.border, backgroundColor: method === m ? colors.brandSoft : colors.card }}>
                <Ionicons name={m === 'SMS' ? 'chatbox-ellipses-outline' : 'call-outline'} size={16} color={method === m ? colors.brand : colors.ink} />
                <Text style={{ fontWeight: '700', color: method === m ? colors.brand : colors.ink }}>{m === 'SMS' ? 'SMS' : 'Voice call'}</Text>
              </Pressable>
            ))}
          </View>
          <Button title="Send code" onPress={sendCode} loading={busy} />
          <Text style={[styles.muted, { fontSize: 12 }]}>Your number is added to ChatSaathi’s WhatsApp Business account, so you don’t need your own Meta account.</Text>
        </>
      ) : (
        <>
          {info ? <Text style={{ backgroundColor: colors.brandSoft, color: colors.brand, padding: 12, borderRadius: 12 }}>{info}</Text> : null}
          <Field label="6-digit code" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad"
            autoComplete="sms-otp" textContentType="oneTimeCode" maxLength={6} placeholder="••••••" autoFocus
            style={{ fontSize: 20, letterSpacing: 8, textAlign: 'center' }} />
          <Button title="Verify and connect" onPress={verify} loading={busy} disabled={code.length !== 6} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title={wait > 0 ? `Resend in ${wait}s` : 'Resend SMS'} variant="secondary" onPress={() => resend('SMS')} disabled={busy || wait > 0} style={{ flex: 1 }} />
            <Button title="Call me" variant="secondary" icon="call-outline" onPress={() => resend('VOICE')} disabled={busy || wait > 0} style={{ flex: 1 }} />
          </View>
          <Pressable onPress={() => { setStarted(null); setError(null); setInfo(null); }} hitSlop={8}>
            <Text style={{ color: colors.inkMuted, fontWeight: '600' }}>Use a different number</Text>
          </Pressable>
        </>
      )}
    </Card>
  );
}
