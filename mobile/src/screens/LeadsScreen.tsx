import { useCallback, useMemo, useState } from 'react';
import { FlatList, Linking, Modal, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { api, type Lead } from '../lib/api';
import { displayPhone, timeAgo } from '../lib/format';
import { colors, statusStyle } from '../lib/theme';
import { Avatar, Badge, Chip, Empty, ErrorNote, styles } from '../components/ui';

const STAGES = ['NEW', 'CONTACTED', 'QUALIFIED', 'CONVERTED', 'LOST'];

export default function Leads() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [stage, setStage] = useState('');
  const [picking, setPicking] = useState<Lead | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setLeads(await api<Lead[]>('/leads'));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const visible = useMemo(() => (stage ? leads.filter((l) => l.status === stage) : leads), [leads, stage]);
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

  return (
    <View style={{ flex: 1 }}>
      <View style={{ backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 12, gap: 8 }}>
          <Chip label="All" count={leads.length} active={!stage} onPress={() => setStage('')} />
          {STAGES.map((s) => <Chip key={s} label={statusStyle[s].label} count={count(s)} active={stage === s} onPress={() => setStage(s)} />)}
        </ScrollView>
      </View>
      <FlatList
        data={visible}
        keyExtractor={(l) => l.id}
        contentContainerStyle={{ padding: 12, gap: 10 }}
        ListHeaderComponent={<ErrorNote message={error} />}
        ListEmptyComponent={<Empty icon="person-add-outline" title="No leads here yet" text="The AI saves a lead whenever a customer shows interest in buying, enrolling or booking." />}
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
              <Pressable onPress={() => setPicking(l)} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }} accessibilityLabel="Change stage">
                <Badge status={l.status} />
                <Ionicons name="chevron-down" size={14} color={colors.inkMuted} />
              </Pressable>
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
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
