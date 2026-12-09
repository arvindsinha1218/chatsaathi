import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useAppNavigation } from '../navigation';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { api, type Conversation } from '../lib/api';
import { timeAgo } from '../lib/format';
import { colors } from '../lib/theme';
import { Avatar, Badge, Chip, Empty, ErrorNote, styles } from '../components/ui';
import { LanguageBadge, TemperatureBadge } from '../components/aiInsights';

const FILTERS = [
  { value: '', label: 'All' },
  { value: 'HUMAN_HANDOVER', label: 'Needs team' },
  { value: 'OPEN', label: 'AI' },
  { value: 'CLOSED', label: 'Closed' },
];

export default function Inbox() {
  const navigation = useAppNavigation();
  const [list, setList] = useState<Conversation[]>([]);
  const [filter, setFilter] = useState('');
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setList(await api<Conversation[]>(`/conversations${filter ? `?status=${filter}` : ''}`));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [filter]);

  // Refresh while the tab is visible.
  useFocusEffect(useCallback(() => {
    load();
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
  }, [load]));

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? list.filter((c) => `${c.contactName ?? ''} ${c.contactPhone ?? ''} ${c.lastMessagePreview}`.toLowerCase().includes(q)) : list;
  }, [list, query]);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: 16, paddingBottom: 8, gap: 10, backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name="search" size={18} color="#9aa9a4" style={{ position: 'absolute', left: 12, zIndex: 1 }} />
          <TextInput style={[styles.input, { flex: 1, paddingLeft: 38, paddingVertical: 10 }]} placeholder="Search name, number or message"
            placeholderTextColor="#9aa9a4" value={query} onChangeText={setQuery} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {FILTERS.map((f) => <Chip key={f.value} label={f.label} active={filter === f.value} onPress={() => setFilter(f.value)} />)}
        </View>
      </View>
      <FlatList
        data={visible}
        keyExtractor={(c) => c.id}
        ListHeaderComponent={error ? <View style={{ padding: 16, paddingBottom: 0 }}><ErrorNote message={error} /></View> : undefined}
        ListEmptyComponent={<Empty icon="chatbubbles-outline" title={query ? 'No matches' : 'No conversations yet'} text={query ? 'Try another name or number.' : 'Messages to your WhatsApp number appear here.'} />}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
        renderItem={({ item: c }) => (
          <Pressable onPress={() => navigation.navigate('Conversation', { id: c.id })}
            style={({ pressed }) => [{ flexDirection: 'row', gap: 12, padding: 16, backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.border }, pressed && { backgroundColor: colors.canvas }]}>
            <Avatar name={c.contactName || c.contactPhone} size={44} />
            <View style={{ flex: 1, gap: 3 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Text style={{ fontWeight: '700', color: colors.ink, flex: 1, fontSize: 15 }} numberOfLines={1}>{c.contactName || `+${c.contactPhone}`}</Text>
                <Text style={{ fontSize: 12, color: colors.inkMuted }}>{timeAgo(c.lastMessageAt)}</Text>
              </View>
              <Text style={styles.muted} numberOfLines={1}>{c.lastMessagePreview || 'No messages'}</Text>
              <View style={{ marginTop: 3, flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <Badge status={c.status} />
                <TemperatureBadge value={c.leadTemperature} />
                <LanguageBadge code={c.language} />
              </View>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}
