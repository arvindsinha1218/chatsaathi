import { useCallback, useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, RefreshControl, ScrollView, Share, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { api, apiText, type Lead } from '../lib/api';
import { displayPhone, timeAgo } from '../lib/format';
import { colors, statusStyle } from '../lib/theme';
import { Avatar, Badge, Button, Chip, Empty, ErrorNote, Field, styles } from '../components/ui';
import { TEMPERATURES, TemperatureBadge, type Temperature } from '../components/aiInsights';

const STAGES = ['NEW', 'CONTACTED', 'QUALIFIED', 'CONVERTED', 'LOST'];

export default function Leads() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [stage, setStage] = useState('');
  const [temp, setTemp] = useState<Temperature | ''>('');
  const [picking, setPicking] = useState<Lead | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', phoneNumber: '', enquiry: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLeads(await api<Lead[]>('/leads'));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const visible = useMemo(() => leads.filter((l) => (!stage || l.status === stage) && (!temp || l.temperature === temp)), [leads, stage, temp]);
  const hotCount = leads.filter((l) => l.temperature === 'HOT').length;
  const count = (s: string) => leads.filter((l) => l.status === s).length;

  const setLeadStage = async (lead: Lead, status: string) => {
    setPicking(null);
    setLeads((ls) => ls.map((l) => (l.id === lead.id ? { ...l, status } : l))); // optimistic
    try {
      await api(`/leads/${lead.id}`, { method: 'PUT', body: { status } });
    } catch (e) {
      setError((e as Error).message);
      load();
    }
  };

  const setLeadTemperature = async (lead: Lead, temperature: Temperature) => {
    setPicking(null);
    setLeads((ls) => ls.map((l) => (l.id === lead.id ? { ...l, temperature } : l))); // optimistic
    try {
      await api(`/leads/${lead.id}`, { method: 'PUT', body: { temperature } });
    } catch (e) {
      setError((e as Error).message);
      load();
    }
  };

  const addLead = async () => {
    setFormError(null);
    if (!form.name.trim() && !form.phoneNumber.trim()) return setFormError('Enter a name or a phone number.');
    setSaving(true);
    try {
      await api('/leads', { method: 'POST', body: form });
      setAdding(false);
      setForm({ name: '', phoneNumber: '', enquiry: '', notes: '' });
      await load();
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const exportCsv = async () => {
    setError(null);
    try {
      const csv = await apiText('/leads/export');
      await Share.share({ title: 'leads.csv', message: csv });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={{ backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingTop: 12 }}>
          <Button title="Add lead" icon="person-add-outline" onPress={() => { setFormError(null); setAdding(true); }} style={{ flex: 1, paddingVertical: 9 }} />
          <Button title="Export CSV" icon="share-outline" variant="secondary" onPress={exportCsv} style={{ flex: 1, paddingVertical: 9 }} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 12, gap: 8 }}>
          <Chip label="All" count={leads.length} active={!stage} onPress={() => setStage('')} />
          {STAGES.map((s) => <Chip key={s} label={statusStyle[s].label} count={count(s)} active={stage === s} onPress={() => setStage(s)} />)}
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingBottom: 12 }}>
          {TEMPERATURES.map((t) => (
            <Chip key={t.key} label={t.label} count={t.key === 'HOT' ? hotCount : undefined} active={temp === t.key} onPress={() => setTemp(temp === t.key ? '' : t.key)} />
          ))}
        </View>
      </View>
      <FlatList
        data={visible}
        keyExtractor={(l) => l.id}
        contentContainerStyle={{ padding: 12, gap: 10 }}
        ListHeaderComponent={<ErrorNote message={error} />}
        ListEmptyComponent={<Empty icon="person-add-outline" title="No leads here yet" text="The AI saves a lead whenever a customer shows interest in buying, enrolling or booking, and marks it hot, warm or cold." />}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
        renderItem={({ item: l }) => (
          <View style={{ backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Avatar name={l.name || l.phoneNumber} />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ fontWeight: '700', color: colors.ink, fontSize: 15, flex: 1 }} numberOfLines={1}>{l.name || 'Unknown'}</Text>
                  <Text style={{ fontSize: 12, color: colors.inkMuted }}>{timeAgo(l.createdAt)}</Text>
                </View>
                {l.enquiry ? <Text style={[styles.muted, { marginTop: 3 }]}>{l.enquiry}</Text> : null}
                {l.notes ? <Text style={{ marginTop: 4, fontSize: 13, color: colors.ink, fontStyle: 'italic' }}>“{l.notes}”</Text> : null}
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Pressable onPress={() => setPicking(l)} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }} accessibilityLabel="Change stage or temperature">
                <Badge status={l.status} />
                <Ionicons name="chevron-down" size={14} color={colors.inkMuted} />
              </Pressable>
              <Pressable onPress={() => setPicking(l)} hitSlop={4} accessibilityLabel="Change temperature"><TemperatureBadge value={l.temperature} /></Pressable>
              {l.source === 'WHATSAPP_AI' && <Text style={{ fontSize: 12, color: colors.brand, fontWeight: '600' }}>✦ AI</Text>}
              <View style={{ flex: 1 }} />
              {l.phoneNumber ? (
                <>
                  <Pressable onPress={() => Linking.openURL(`https://wa.me/${l.phoneNumber!.replace(/\D/g, '')}`)} hitSlop={6}
                    style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Open in WhatsApp">
                    <Ionicons name="logo-whatsapp" size={18} color={colors.brand} />
                  </Pressable>
                  <Pressable onPress={() => Linking.openURL(`tel:${displayPhone(l.phoneNumber)}`)} hitSlop={6}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.brand, borderRadius: 18, paddingHorizontal: 14, height: 36 }} accessibilityLabel="Call">
                    <Ionicons name="call" size={15} color="#fff" />
                    <Text style={{ color: '#fff', fontWeight: '700' }}>Call</Text>
                  </Pressable>
                </>
              ) : null}
            </View>
          </View>
        )}
      />

      <Modal visible={adding} transparent animationType="slide" onRequestClose={() => setAdding(false)}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <Pressable style={{ flex: 1, backgroundColor: 'rgba(10,20,17,0.45)', justifyContent: 'flex-end' }} onPress={() => setAdding(false)}>
            <Pressable style={{ backgroundColor: colors.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 32 }}>
              <ScrollView contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
                <Text style={{ fontSize: 18, fontWeight: '800', color: colors.ink }}>Add a lead</Text>
                <ErrorNote message={formError} />
                <Field label="Name" value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} autoCapitalize="words" />
                <Field label="Phone number" value={form.phoneNumber} onChangeText={(v) => setForm({ ...form, phoneNumber: v })} keyboardType="phone-pad" placeholder="+91 98765 43210" />
                <Field label="Enquiry" value={form.enquiry} onChangeText={(v) => setForm({ ...form, enquiry: v })} multiline placeholder="What are they interested in?" />
                <Field label="Notes" value={form.notes} onChangeText={(v) => setForm({ ...form, notes: v })} multiline />
                <Button title="Save lead" onPress={addLead} loading={saving} />
              </ScrollView>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={!!picking} transparent animationType="fade" onRequestClose={() => setPicking(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(10,20,17,0.45)', justifyContent: 'flex-end' }} onPress={() => setPicking(null)}>
          <Pressable style={{ backgroundColor: colors.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 36, gap: 6 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: colors.ink, marginBottom: 8 }}>Move {picking?.name || 'lead'} to…</Text>
            {STAGES.map((s) => (
              <Pressable key={s} onPress={() => picking && setLeadStage(picking, s)}
                style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, paddingHorizontal: 8, borderRadius: 10 }, pressed && { backgroundColor: colors.canvas }]}>
                <Badge status={s} />
                {picking?.status === s && <Ionicons name="checkmark" size={20} color={colors.brand} />}
              </Pressable>
            ))}
            <Text style={{ fontSize: 15, fontWeight: '800', color: colors.ink, marginTop: 10, marginBottom: 4 }}>How ready to buy?</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {TEMPERATURES.map((t) => (
                <Pressable key={t.key} onPress={() => picking && setLeadTemperature(picking, t.key)}
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 10, borderRadius: 12, backgroundColor: t.bg, borderWidth: 2, borderColor: picking?.temperature === t.key ? t.fg : 'transparent' }}>
                  <Ionicons name={t.icon} size={15} color={t.fg} />
                  <Text style={{ fontWeight: '700', color: t.fg }}>{t.label}</Text>
                </Pressable>
              ))}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
