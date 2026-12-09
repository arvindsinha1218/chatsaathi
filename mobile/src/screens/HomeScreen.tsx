import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useAppNavigation } from '../navigation';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { api, type Conversation, type DailyPoint, type KnowledgeDoc, type Subscription, type Summary, type WhatsAppAccount } from '../lib/api';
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

function niceMax(v: number) {
  if (v <= 4) return 4;
  const pow = Math.pow(10, Math.floor(Math.log10(v)));
  const m = v / pow;
  return (m <= 2 ? 2 : m <= 5 ? 5 : 10) * pow;
}

/** Messages per day, stacked: customers (grey), AI replies (green), team replies (saffron). */
function ActivityChart({ data }: { data: DailyPoint[] }) {
  const max = niceMax(Math.max(0, ...data.map((d) => d.customer + d.ai + d.team)));
  const empty = data.every((d) => d.customer + d.ai + d.team === 0);
  const H = 120;
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: H, gap: 4 }}>
        {data.map((d) => (
          <View key={d.date} style={{ flex: 1, height: H, justifyContent: 'flex-end' }}>
            {d.team > 0 && <View style={{ height: (H * d.team) / max, backgroundColor: '#f6ad2f', borderTopLeftRadius: 3, borderTopRightRadius: 3 }} />}
            {d.ai > 0 && <View style={{ height: (H * d.ai) / max, backgroundColor: colors.brand }} />}
            {d.customer > 0 && <View style={{ height: (H * d.customer) / max, backgroundColor: '#cbd5e1' }} />}
            <View style={{ height: 1, backgroundColor: colors.border }} />
          </View>
        ))}
      </View>
      {empty && (
        <View style={{ position: 'absolute', left: 0, right: 0, top: H / 2 - 14, alignItems: 'center' }}>
          <Text style={{ backgroundColor: colors.card, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, fontSize: 12, color: colors.inkMuted }}>No messages in the last 14 days</Text>
        </View>
      )}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
        <Text style={{ fontSize: 11, color: colors.inkMuted }}>{data[0] ? new Date(data[0].date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : ''}</Text>
        <Text style={{ fontSize: 11, color: colors.inkMuted }}>Today</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 14, marginTop: 8 }}>
        {([['Customers', '#cbd5e1'], ['AI', colors.brand], ['Team', '#f6ad2f']] as const).map(([l, c]) => (
          <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: c }} />
            <Text style={{ fontSize: 12, color: colors.inkMuted }}>{l}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export default function Home() {
  const { user } = useAuth();
  const navigation = useAppNavigation();
  const [s, setS] = useState<Summary | null>(null);
  const [recent, setRecent] = useState<Conversation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [daily, setDaily] = useState<DailyPoint[]>([]);
  const [sub, setSub] = useState<Subscription | null>(null);
  const [numbers, setNumbers] = useState<WhatsAppAccount[] | null>(null);
  const [docs, setDocs] = useState<KnowledgeDoc[] | null>(null);

  const load = useCallback(async () => {
    try {
      const [summary, convs] = await Promise.all([api<Summary>('/analytics/summary'), api<Conversation[]>('/conversations')]);
      setS(summary);
      setRecent(convs.slice(0, 5));
      setError(null);
      api<DailyPoint[]>('/analytics/daily?days=14').then(setDaily).catch(() => setDaily([]));
      api<Subscription>('/billing/subscription').then(setSub).catch(() => undefined);
      api<WhatsAppAccount[]>('/whatsapp/numbers').then(setNumbers).catch(() => setNumbers([]));
      api<KnowledgeDoc[]>('/knowledge/documents').then(setDocs).catch(() => setDocs([]));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const daysLeft = sub ? Math.max(0, Math.ceil((new Date(sub.currentPeriodEnd).getTime() - Date.now()) / 86_400_000)) : 0;
  const steps: { done: boolean; label: string; go?: () => void }[] = [
    { done: true, label: 'Create your account' },
    { done: (docs?.length ?? 0) > 0, label: 'Add business knowledge', go: () => navigation.navigate('Tabs', { screen: 'Knowledge' }) },
    { done: (numbers?.length ?? 0) > 0, label: 'Connect WhatsApp number', go: () => navigation.navigate('WhatsApp') },
    { done: recent.length > 0, label: 'Receive your first enquiry', go: () => navigation.navigate('Tabs', { screen: 'Inbox' }) },
  ];
  const doneCount = steps.filter((x) => x.done).length;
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

        {sub && (!sub.usable || (sub.status === 'TRIAL' && daysLeft <= 7)) && (
          <Pressable onPress={() => navigation.navigate('Billing')}>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: sub.usable ? colors.skySoft : colors.dangerSoft, borderColor: sub.usable ? '#bae6fd' : '#fecaca' }}>
              <Ionicons name={sub.usable ? 'time-outline' : 'alert-circle-outline'} size={20} color={sub.usable ? colors.sky : colors.danger} />
              <Text style={{ flex: 1, color: colors.ink }}>
                {sub.usable ? `Free trial: ${daysLeft} day${daysLeft === 1 ? '' : 's'} left. See plans.` : 'Your subscription has ended, so AI replies are paused. Choose a plan.'}
              </Text>
              <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
            </Card>
          </Pressable>
        )}

        {doneCount < steps.length && numbers && docs && (
          <Card style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontWeight: '700', color: colors.ink, fontSize: 16 }}>Get set up</Text>
              <Text style={{ fontSize: 12, color: colors.inkMuted, fontWeight: '600' }}>{doneCount} of {steps.length}</Text>
            </View>
            <View style={{ height: 6, backgroundColor: colors.slateSoft, borderRadius: 3, overflow: 'hidden' }}>
              <View style={{ height: 6, width: `${(doneCount / steps.length) * 100}%`, backgroundColor: colors.brand }} />
            </View>
            {steps.map((st) => (
              <Pressable key={st.label} disabled={st.done || !st.go} onPress={st.go} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}>
                <Ionicons name={st.done ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={st.done ? colors.brand : '#cbd5e1'} />
                <Text style={{ flex: 1, color: st.done ? colors.inkMuted : colors.ink, textDecorationLine: st.done ? 'line-through' : 'none', fontWeight: st.done ? '400' : '600' }}>{st.label}</Text>
                {!st.done && <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />}
              </Pressable>
            ))}
          </Card>
        )}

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

        <Card style={{ gap: 10 }}>
          <Text style={{ fontWeight: '700', color: colors.ink, fontSize: 16 }}>Messages, last 14 days</Text>
          <ActivityChart data={daily} />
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
