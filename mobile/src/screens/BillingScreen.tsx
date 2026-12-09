import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { api, rupees, type Plan, type Subscription, type Usage } from '../lib/api';
import { useAuth } from '../lib/auth';
import { colors } from '../lib/theme';
import { Badge, Button, Card, ErrorNote, SuccessNote, styles, type IconName } from '../components/ui';

const n = (v: number | undefined) => (v == null ? '–' : v.toLocaleString('en-IN'));

export default function BillingScreen() {
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const [plans, setPlans] = useState<Plan[]>([]);
  const [sub, setSub] = useState<Subscription | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [choosing, setChoosing] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, s, u] = await Promise.all([api<Plan[]>('/billing/plans'), api<Subscription>('/billing/subscription'), api<Usage>('/usage/summary')]);
      setPlans(p);
      setSub(s);
      setUsage(u);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const choose = async (code: string) => {
    setError(null);
    setNotice(null);
    setChoosing(code);
    try {
      await api('/billing/checkout', { method: 'POST', body: { plan: code } });
      await load();
    } catch (e) {
      // Online payments are not enabled yet: the server explains how to upgrade.
      setNotice((e as Error).message);
    } finally {
      setChoosing(null);
    }
  };

  const pct = usage && usage.aiRepliesLimit > 0 ? Math.min(100, Math.round((100 * usage.aiRepliesUsed) / usage.aiRepliesLimit)) : 0;
  const daysLeft = sub ? Math.max(0, Math.ceil((new Date(sub.currentPeriodEnd).getTime() - Date.now()) / 86_400_000)) : 0;
  const month = usage ? new Date(usage.period + '-01').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) : '';

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
      <ErrorNote message={error} />
      <SuccessNote message={notice} />

      <View style={{ backgroundColor: colors.inkDark, borderRadius: 20, padding: 20 }}>
        <Text style={{ fontSize: 12, fontWeight: '700', letterSpacing: 1, color: '#94a3b8' }}>CURRENT PLAN</Text>
        {sub && (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 }}>
              <Text style={{ fontSize: 28, fontWeight: '800', color: '#fff' }}>{sub.planName}</Text>
              <Badge status={sub.status} />
            </View>
            <Text style={{ marginTop: 6, color: '#cbd5e1', fontSize: 14 }}>
              {sub.status === 'TRIAL' ? 'Trial ends' : 'Renews'} on {new Date(sub.currentPeriodEnd).toLocaleDateString('en-IN', { dateStyle: 'long' })}
              {sub.usable ? ` · ${daysLeft} day${daysLeft === 1 ? '' : 's'} left` : ''}
            </Text>
            {!sub.usable && (
              <Text style={{ marginTop: 10, backgroundColor: 'rgba(233,147,14,0.18)', color: '#fcd34d', padding: 10, borderRadius: 10, fontSize: 13 }}>
                Your subscription has ended, so AI replies are paused. Choose a plan to resume.
              </Text>
            )}
          </>
        )}
      </View>

      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ fontWeight: '700', color: colors.ink }}>Usage in {month}</Text>
          <Text style={{ fontSize: 12, color: colors.inkMuted }}>Resets on the 1st</Text>
        </View>
        <View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ color: colors.ink, fontWeight: '600' }}>AI replies</Text>
            <Text style={{ color: colors.inkMuted }}>{n(usage?.aiRepliesUsed)} / {n(usage?.aiRepliesLimit)}</Text>
          </View>
          <View style={{ height: 10, backgroundColor: colors.slateSoft, borderRadius: 5, marginTop: 8, overflow: 'hidden' }}>
            <View style={{ height: 10, width: `${pct}%`, backgroundColor: pct > 90 ? colors.saffron : colors.brand, borderRadius: 5 }} />
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {([
            ['Received', usage?.inboundMessages, 'arrow-down-outline'],
            ['Sent', usage?.outboundMessages, 'arrow-up-outline'],
            ['AI tokens', usage?.aiTokens, 'hardware-chip-outline'],
          ] as [string, number | undefined, IconName][]).map(([label, value, icon]) => (
            <View key={label} style={{ flex: 1, backgroundColor: colors.canvas, borderRadius: 12, padding: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name={icon} size={13} color={colors.inkMuted} />
                <Text style={{ fontSize: 12, color: colors.inkMuted }}>{label}</Text>
              </View>
              <Text style={{ marginTop: 4, fontSize: 18, fontWeight: '800', color: colors.ink }}>{n(value)}</Text>
            </View>
          ))}
        </View>
      </Card>

      <Text style={[styles.h1, { fontSize: 20, marginTop: 8 }]}>Plans</Text>
      {plans.map((p) => {
        const current = sub?.plan === p.code;
        const featured = p.code === 'GROWTH';
        const activeCurrent = current && sub?.status === 'ACTIVE';
        return (
          <Card key={p.code} style={[{ gap: 10 }, featured && { borderColor: colors.brand, borderWidth: 2 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 18, fontWeight: '800', color: colors.ink, flex: 1 }}>{p.name}</Text>
              {featured && <Text style={{ backgroundColor: colors.brand, color: '#fff', fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}>Recommended</Text>}
              {current && <Text style={{ backgroundColor: colors.slateSoft, color: colors.slate, fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}>Current</Text>}
            </View>
            <Text style={{ fontSize: 30, fontWeight: '800', color: colors.ink }}>
              {rupees(p.monthlyPricePaise)}<Text style={{ fontSize: 14, fontWeight: '400', color: colors.inkMuted }}> /month</Text>
            </Text>
            {[
              `${p.maxWhatsappNumbers} WhatsApp number${p.maxWhatsappNumbers > 1 ? 's' : ''}`,
              `${p.maxUsers} team member${p.maxUsers > 1 ? 's' : ''}`,
              `${p.aiRepliesPerMonth.toLocaleString('en-IN')} AI replies / month`,
              p.pdfKnowledgeBase ? 'PDF knowledge base' : 'FAQ & text knowledge base',
              'Lead capture & human handover',
            ].map((f) => (
              <View key={f} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="checkmark" size={16} color={colors.brand} />
                <Text style={{ color: colors.ink }}>{f}</Text>
              </View>
            ))}
            {isOwner && (
              <Button
                title={current ? (activeCurrent ? 'Current plan' : 'Subscribe') : `Choose ${p.name}`}
                variant={featured ? 'primary' : 'secondary'}
                disabled={activeCurrent}
                loading={choosing === p.code}
                onPress={() => choose(p.code)}
                style={{ marginTop: 4 }}
              />
            )}
          </Card>
        );
      })}
      {!isOwner && <Text style={[styles.muted, { textAlign: 'center' }]}>Only the business owner can change the plan.</Text>}
      <Text style={{ fontSize: 12, color: colors.inkMuted, marginBottom: 12 }}>
        Prices exclude GST, Meta’s WhatsApp conversation charges and usage beyond the plan allowance.
      </Text>
    </ScrollView>
  );
}
