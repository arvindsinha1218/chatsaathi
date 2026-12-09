import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useAuth } from '../lib/auth';
import { colors } from '../lib/theme';
import { Button, ErrorNote, styles } from '../components/ui';
import { useAppNavigation } from '../navigation';

export default function Login() {
  const { signIn } = useAuth();
  const navigation = useAppNavigation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!email || !password) return setError('Enter your email and password.');
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.inkDark }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', marginBottom: 28 }}>
            <View style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="chatbubble-ellipses" size={28} color="#fff" />
            </View>
            <Text style={{ marginTop: 14, fontSize: 26, fontWeight: '800', color: '#fff' }}>
              Chat<Text style={{ color: '#72d3ab' }}>Saathi</Text>
            </Text>
            <Text style={{ marginTop: 6, color: '#9fb6ad', fontSize: 14 }}>Your AI assistant on WhatsApp</Text>
          </View>

          <View style={{ backgroundColor: colors.card, borderRadius: 20, padding: 20, gap: 14 }}>
            <Text style={{ fontSize: 20, fontWeight: '800', color: colors.ink }}>Welcome back</Text>
            <ErrorNote message={error} />
            <View>
              <Text style={styles.label}>Work email</Text>
              <TextInput style={styles.input} value={email} onChangeText={setEmail} placeholder="you@business.com" placeholderTextColor="#9aa9a4"
                keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="username" />
            </View>
            <View>
              <Text style={styles.label}>Password</Text>
              <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password"
                textContentType="password" onSubmitEditing={submit} returnKeyType="go" />
            </View>
            <Button title="Log in" onPress={submit} loading={busy} />
          </View>
          <Pressable onPress={() => navigation.navigate('SignUp')} style={{ marginTop: 20 }} hitSlop={8}>
            <Text style={{ textAlign: 'center', color: '#9fb6ad', fontSize: 14 }}>
              New business? <Text style={{ color: '#72d3ab', fontWeight: '700' }}>Start a free trial</Text>
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
