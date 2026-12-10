import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons/static';
import { checkReferral } from '../lib/api';
import { PRIVACY_URL } from '../config';
import { useAuth } from '../lib/auth';
import { colors } from '../lib/theme';
import { Button, Chip, ErrorNote, Field, styles } from '../components/ui';
import { useAppNavigation } from '../navigation';

const BUSINESS_TYPES = ['Real estate', 'Coaching institute', 'Clinic', 'Travel agency', 'Retail', 'Restaurant', 'Other'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SignUpScreen() {
  const { signUp } = useAuth();
  const navigation = useAppNavigation();
  const [form, setForm] = useState({ businessName: '', businessType: BUSINESS_TYPES[0], name: '', email: '', password: '', referralCode: '' });
  const [referrer, setReferrer] = useState<string | null>(null); // '' = code not found
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  // Show who invited them, and catch a mistyped code before they submit.
  useEffect(() => {
    const code = form.referralCode.trim();
    setReferrer(null);
    if (code.length < 6) return;
    const t = setTimeout(() => {
      checkReferral(code).then((name) => setReferrer(name ?? '')).catch(() => undefined);
    }, 400);
    return () => clearTimeout(t);
  }, [form.referralCode]);

  const submit = async () => {
    setError(null);
    if (!form.businessName.trim()) return setError('Enter your business name.');
    if (!form.name.trim()) return setError('Enter your name.');
    if (!EMAIL.test(form.email.trim())) return setError('Enter a valid work email.');
    if (form.password.length < 8) return setError('Choose a password of at least 8 characters.');
    setBusy(true);
    try {
      await signUp({ ...form, referralCode: form.referralCode.trim() }); // signed in on success; the app switches to the dashboard
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.inkDark }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }} keyboardShouldPersistTaps="handled">
          <View style={{ marginBottom: 20 }}>
            <Text style={{ fontSize: 26, fontWeight: '800', color: '#fff' }}>Start your free trial</Text>
            <Text style={{ marginTop: 6, color: '#9fb6ad', fontSize: 14 }}>14 days free, then ₹99/month. No card required.</Text>
          </View>

          <View style={{ backgroundColor: colors.card, borderRadius: 20, padding: 20, gap: 14 }}>
            <ErrorNote message={error} />
            <Field label="Business name" value={form.businessName} onChangeText={set('businessName')} placeholder="Sharma Coaching Classes" autoCapitalize="words" />
            <View>
              <Text style={styles.label}>Industry</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {BUSINESS_TYPES.map((t) => <Chip key={t} label={t} active={form.businessType === t} onPress={() => set('businessType')(t)} />)}
              </View>
            </View>
            <Field label="Your name" value={form.name} onChangeText={set('name')} autoCapitalize="words" autoComplete="name" textContentType="name" />
            <Field label="Work email" value={form.email} onChangeText={set('email')} placeholder="you@business.com" keyboardType="email-address"
              autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
            <Field label="Password" value={form.password} onChangeText={set('password')} secureTextEntry autoComplete="new-password"
              textContentType="newPassword" hint="At least 8 characters." />
            <Field label="Referral code (optional)" value={form.referralCode} onChangeText={(v) => set('referralCode')(v.toUpperCase())}
              placeholder="e.g. AB7K9QXZ" autoCapitalize="characters" autoCorrect={false} maxLength={16}
              hint={referrer === '' ? 'We could not find this code. Check it, or leave it empty.' : undefined}
              onSubmitEditing={submit} returnKeyType="go" />
            {!!referrer && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.saffronSoft, borderRadius: 12, padding: 12 }}>
                <Ionicons name="gift-outline" size={16} color={colors.saffron} />
                <Text style={{ color: colors.ink, flex: 1 }}>You were invited by <Text style={{ fontWeight: '700' }}>{referrer}</Text>.</Text>
              </View>
            )}
            <Text style={{ fontSize: 12, color: colors.inkMuted }}>
              By creating an account you agree to our{' '}
              <Text style={{ color: colors.brand, fontWeight: '700' }} onPress={() => Linking.openURL(PRIVACY_URL)}>Privacy Policy</Text>.
            </Text>
            <Button title={busy ? 'Creating your account…' : 'Create account'} onPress={submit} loading={busy} />
          </View>

          <Pressable onPress={() => navigation.navigate('Login')} style={{ marginTop: 20 }} hitSlop={8}>
            <Text style={{ textAlign: 'center', color: '#9fb6ad', fontSize: 14 }}>
              Already have an account? <Text style={{ color: '#72d3ab', fontWeight: '700' }}>Log in</Text>
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
