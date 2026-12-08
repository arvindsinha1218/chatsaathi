import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useAppNavigation } from '../navigation';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { api, type Conversation, type Summary } from '../lib/api';
import { useAuth } from '../lib/auth';
import { greeting, timeAgo } from '../lib/format';
import { colors } from '../lib/theme';
import { Avatar, Badge, Card, ErrorNote, styles, type IconName } from '../components/ui';

function Stat({ icon, label, value, hint, tint, bg }: { icon: IconName; label: string; value: string; hint?: string; tint: string; bg: string }) {
  return (
    <Card style={{ flex: 1, minWidth: '45%' }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
        <Text style={{ fontSize: 13, color: colors.inkMuted, fontWeight: '500', flex: 1 }}>{label}</Text>
        <View style={{ width: 30, height: 30, borderRadius: 10, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={icon} size={16} color={tint} />
        </View>
      </View>
      <Text style={{ marginTop: 10, fontSize: 28, fontWeight: '800', color: colors.ink, fontVariant: ['tabular-nums'] }}>{value}</Text>
      {hint ? <Text style={{ marginTop: 4, fontSize: 11, color: colors.inkMuted }}>{hint}</Text> : null}
    </Card>
  );
}

export default function Home() {
  const { user } = useAuth();
  const navigation = useAppNavigation();
  const [s, setS] = useState<Summary | null>(null);
  const [recent, setRecent] = useState<Conversation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [summary, convs] = await Promise.all([api<Summary>('/analytics/summary'), api<Conversation[]>('/conversations')]);
      setS(summary);
      setRecent(convs.slice(0, 5));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const pct = s && s.aiRepliesLimit > 0 ? Math.min(100, Math.round((100 * s.aiRepliesUsed) / s.aiRepliesLimit)) : 0;
  const n = (v: number | undefined) => (v == null ? '–' : v.toLocaleString('en-IN'));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.canvas }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <View style={{ marginBottom: 4 }}>
          <Text style={styles.h1}>{greeting()}, {user?.name.split(' ')[0]}</Text>
          <Text style={styles.muted}>{user?.tenantName}</Text>
        </View>
        <ErrorNote message={error} />

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          <Stat icon="chatbubble-outline" label="Today's messages" value={n(s?.messagesToday)} tint={colors.sky} bg={colors.skySoft} />
          <Stat icon="person-add-outline" label="New leads" value={n(s?.newLeadsThisWeek)} hint="Last 7 days" tint={colors.violet} bg={colors.violetSoft} />
          <Stat icon="sparkles-outline" label="Handled by AI" value={s?.aiHandledPercent == null ? '–' : `${s.aiHandledPercent}%`} hint="This month" tint={colors.brand} bg={colors.brandSoft} />
          <Stat icon="people-outline" label="Waiting for team" value={n(s?.pendingHumanReplies)} tint={colors.saffron} bg={colors.saffronSoft} />
        </View>

        <Card>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ fontWeight: '700', color: colors.ink }}>AI replies this month</Text>
            <Text style={{ color: colors.inkMuted, fontVariant: ['tabular-nums'] }}>{n(s?.aiRepliesUsed)} / {n(s?.aiRepliesLimit)}</Text>
          </View>
          <View style={{ height: 8, backgroundColor: colors.slateSoft, borderRadius: 4, marginTop: 10, overflow: 'hidden' }}>
            <View style={{ height: 8, width: `${pct}%`, backgroundColor: pct > 90 ? colors.saffron : colors.brand, borderRadius: 4 }} />
          </View>
        </Card>

        <Card style={{ padding: 0 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, paddingBottom: 8 }}>
            <Text style={{ fontWeight: '700', color: colors.ink, fontSize: 16 }}>Recent conversations</Text>
            <Pressable onPress={() => navigation.navigate('Tabs', { screen: 'Inbox' })}><Text style={{ color: colors.brand, fontWeight: '600' }}>See all</Text></Pressable>
          </View>
          {recent.length === 0 ? (
            <Text style={[styles.muted, { padding: 16, paddingTop: 4 }]}>No conversations yet.</Text>
          ) : recent.map((c) => (
            <Pressable key={c.id} onPress={() => navigation.navigate('Conversation', { id: c.id })}
              style={({ pressed }) => [{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.border }, pressed && { backgroundColor: colors.canvas }]}>
              <Avatar name={c.contactName || c.contactPhone} />
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ fontWeight: '600', color: colors.ink, flex: 1 }} numberOfLines={1}>{c.contactName || `+${c.contactPhone}`}</Text>
                  <Text style={{ fontSize: 12, color: colors.inkMuted }}>{timeAgo(c.lastMessageAt)}</Text>
                </View>
                <Text style={styles.muted} numberOfLines={1}>{c.lastMessagePreview}</Text>
              </View>
            </Pressable>
          ))}
        </Card>
        {s && s.pendingHumanReplies > 0 && (
          <Pressable onPress={() => navigation.navigate('Tabs', { screen: 'Inbox' })}>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.saffronSoft, borderColor: '#ffebc4' }}>
              <Ionicons name="hand-left-outline" size={20} color="#b45309" />
              <Text style={{ flex: 1, color: colors.ink }}>{s.pendingHumanReplies} conversation{s.pendingHumanReplies === 1 ? '' : 's'} waiting for your team</Text>
              <Badge status="HUMAN_HANDOVER" />
            </Card>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
