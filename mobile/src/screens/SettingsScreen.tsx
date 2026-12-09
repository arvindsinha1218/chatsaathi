import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { api, type AiSettings, type BusinessProfile } from '../lib/api';
import { useAuth } from '../lib/auth';
import { colors } from '../lib/theme';
import { Button, Card, ErrorNote, Field, Loading, SectionTitle, SuccessNote, styles } from '../components/ui';

const CONFIDENCE_STEPS = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95];

/** Business profile, AI behaviour and data retention (same as "Business & AI" on the web). */
export default function SettingsScreen() {
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const [profile, setProfile] = useState<BusinessProfile | null>(null);
  const [ai, setAi] = useState<AiSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<BusinessProfile>('/business/profile').then(setProfile).catch((e) => setError(e.message));
    api<AiSettings>('/business/settings').then(setAi).catch((e) => setError(e.message));
  }, []);

  const save = useCallback(async () => {
    if (!profile || !ai) return;
    setError(null);
    setNotice(null);
    if (!profile.name.trim()) return setError('Business name is required.');
    setSaving(true);
    try {
      await api('/business/profile', { method: 'PUT', body: profile });
      await api('/business/settings', { method: 'PUT', body: ai });
      setNotice('Settings saved.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }, [profile, ai]);

  if (!profile || !ai) return error ? <View style={{ padding: 16 }}><ErrorNote message={error} /></View> : <Loading />;
  const p = (k: keyof BusinessProfile) => (v: string) => setProfile({ ...profile, [k]: v });
  const editable = isOwner;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
        <ErrorNote message={error} />
        <SuccessNote message={notice} />
        {!isOwner && (
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: colors.slateSoft, padding: 12, borderRadius: 12 }}>
            <Ionicons name="lock-closed-outline" size={16} color={colors.slate} />
            <Text style={{ color: colors.slate, flex: 1 }}>Only the business owner can change these settings.</Text>
          </View>
        )}

        <Card style={{ gap: 12 }}>
          <SectionTitle title="Business profile" text="Shown to the assistant with every question, so it can answer about your name, location and hours." />
          <Field label="Business name" value={profile.name} onChangeText={p('name')} editable={editable} />
          <Field label="Industry" value={profile.businessType ?? ''} onChangeText={p('businessType')} editable={editable} />
          <Field label="About the business" value={profile.description ?? ''} onChangeText={p('description')} editable={editable} multiline
            placeholder="What you offer, who you serve, what makes you different." />
          <Field label="Address" value={profile.address ?? ''} onChangeText={p('address')} editable={editable} />
          <Field label="Business hours" value={profile.businessHours ?? ''} onChangeText={p('businessHours')} editable={editable} placeholder="Mon–Sat, 9 AM – 7 PM" />
          <Field label="Contact phone" value={profile.contactPhone ?? ''} onChangeText={p('contactPhone')} editable={editable} keyboardType="phone-pad" />
          <Field label="Website" value={profile.website ?? ''} onChangeText={p('website')} editable={editable} placeholder="https://" autoCapitalize="none" keyboardType="url" />
        </Card>

        <Card style={{ gap: 14 }}>
          <SectionTitle title="AI assistant" text="Control when the assistant replies and how it hands over to your team." />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '700', color: colors.ink }}>Automatic AI replies</Text>
              <Text style={[styles.muted, { fontSize: 13 }]}>When off, every message waits for your team in the inbox.</Text>
            </View>
            <Switch value={ai.aiEnabled} disabled={!editable} onValueChange={(v) => setAi({ ...ai, aiEnabled: v })}
              trackColor={{ true: colors.brand, false: colors.border }} thumbColor="#fff" />
          </View>
          <Field label="Extra instructions" value={ai.customInstructions ?? ''} onChangeText={(v) => setAi({ ...ai, customInstructions: v })} editable={editable} multiline
            placeholder="Always ask for the customer's preferred location and budget." hint="These cannot override the built-in safety rules." />
          <Field label="Handover message" value={ai.handoverMessage ?? ''} onChangeText={(v) => setAi({ ...ai, handoverMessage: v })} editable={editable} multiline
            hint="Sent to the customer when the assistant passes the conversation to your team." />
          <View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={styles.label}>Minimum confidence</Text>
              <Text style={{ color: colors.brand, fontWeight: '700' }}>{Math.round(ai.confidenceThreshold * 100)}%</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {CONFIDENCE_STEPS.map((c) => {
                const on = Math.abs(ai.confidenceThreshold - c) < 0.001;
                return (
                  <Pressable key={c} disabled={!editable} onPress={() => setAi({ ...ai, confidenceThreshold: c })}
                    style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: on ? colors.brand : colors.border, backgroundColor: on ? colors.brand : colors.card }}>
                    <Text style={{ color: on ? '#fff' : colors.inkMuted, fontWeight: '600', fontSize: 13 }}>{Math.round(c * 100)}%</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={styles.hint}>Lower: more AI replies. Higher: more handovers to your team.</Text>
          </View>
          <Field label="Previous messages the AI reads" value={String(ai.maxHistoryMessages)} editable={editable} keyboardType="number-pad"
            onChangeText={(v) => setAi({ ...ai, maxHistoryMessages: Math.min(20, Math.max(0, Number(v.replace(/\D/g, '')) || 0)) })} hint="0 to 20" />
        </Card>

        <Card style={{ gap: 12 }}>
          <SectionTitle title="Data retention" text="Messages older than this are deleted automatically every night." />
          <Field label="Keep messages for (days)" value={String(profile.messageRetentionDays)} editable={editable} keyboardType="number-pad"
            onChangeText={(v) => setProfile({ ...profile, messageRetentionDays: Number(v.replace(/\D/g, '')) || 0 })} hint="Between 30 and 3650 days." />
        </Card>

        {isOwner && <Button title="Save changes" icon="save-outline" onPress={save} loading={saving} style={{ marginBottom: 16 }} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
