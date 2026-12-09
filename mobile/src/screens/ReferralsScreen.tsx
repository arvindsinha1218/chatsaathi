import { useCallback, useState } from 'react';
import { Linking, RefreshControl, ScrollView, Share, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from '@react-native-vector-icons/ionicons/static';
import { api, referralLink, type ReferralSummary, type ReferredBusiness } from '../lib/api';
import { colors } from '../lib/theme';
import { Button, Card, Empty, ErrorNote, Loading, SectionTitle } from '../components/ui';

const STATUS: Record<ReferredBusiness['status'], { label: string; fg: string; bg: string }> = {
  SIGNED_UP: { label: 'WhatsApp not connected yet', fg: colors.saffron, bg: colors.saffronSoft },
  REWARDED: { label: 'Reward earned', fg: colors.brand, bg: colors.brandSoft },
  LIMIT_REACHED: { label: 'Connected (limit reached)', fg: colors.slate, bg: colors.slateSoft },
};

export default function ReferralsScreen() {
  const [data, setData] = useState<ReferralSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api<ReferralSummary>('/referrals'));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!data) return error ? <View style={{ padding: 16 }}><ErrorNote message={error} /></View> : <Loading />;

  const link = referralLink(data.code);
  const message = `I use ChatSaathi to answer customer enquiries on WhatsApp automatically. Start your free trial with my link: ${link}`;
  const left = Math.max(0, data.maxRewards - data.successful);

  const share = () => Share.share({ message, title: 'ChatSaathi' }).catch(() => undefined);
  const shareWhatsApp = async () => {
    const url = `whatsapp://send?text=${encodeURIComponent(message)}`;
    try {
      await Linking.openURL(url);
    } catch {
      share(); // WhatsApp not installed: fall back to the share sheet
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
      <ErrorNote message={error} />

      <View style={{ backgroundColor: colors.inkDark, borderRadius: 20, padding: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="gift-outline" size={18} color="#fcc35b" />
          <Text style={{ color: '#fcc35b', fontWeight: '700' }}>Get {data.rewardDays} extra days per referral</Text>
        </View>
        <Text style={{ color: '#9fb6ad', marginTop: 8, lineHeight: 20 }}>
          Invite other businesses. When one signs up with your link and connects WhatsApp, your trial or plan runs {data.rewardDays} days longer.
        </Text>
        <View style={{ marginTop: 16, backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 14, padding: 14 }}>
          <Text style={{ color: '#9fb6ad', fontSize: 12 }}>Your referral code</Text>
          <Text selectable style={{ color: '#fff', fontSize: 24, fontWeight: '800', letterSpacing: 3, marginTop: 2 }}>{data.code}</Text>
          <Text selectable numberOfLines={1} style={{ color: '#9fb6ad', fontSize: 12, marginTop: 6 }}>{link}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
          <Button title="WhatsApp" icon="logo-whatsapp" onPress={shareWhatsApp} style={{ flex: 1, backgroundColor: '#25D366' }} />
          <Button title="Share link" icon="share-social-outline" variant="secondary" onPress={share} style={{ flex: 1 }} />
        </View>
      </View>

      <Card>
        <Text style={{ color: colors.inkMuted, fontWeight: '600' }}>Rewards earned</Text>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 4 }}>
          <Text style={{ fontSize: 34, fontWeight: '800', color: colors.ink }}>{data.successful}</Text>
          <Text style={{ color: colors.inkMuted }}>of {data.maxRewards} referrals</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
          {Array.from({ length: data.maxRewards }, (_, i) => (
            <View key={i} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: i < data.successful ? colors.brand : colors.slateSoft }} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', marginTop: 16 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.inkMuted, fontSize: 13 }}>Extra days earned</Text>
            <Text style={{ fontSize: 18, fontWeight: '800', color: colors.ink }}>{data.daysEarned}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.inkMuted, fontSize: 13 }}>Waiting to connect</Text>
            <Text style={{ fontSize: 18, fontWeight: '800', color: colors.ink }}>{data.pending}</Text>
          </View>
        </View>
        <Text style={{ marginTop: 14, color: colors.inkMuted, fontSize: 13, backgroundColor: colors.canvas, padding: 12, borderRadius: 12 }}>
          {data.limitReached
            ? `You have earned the maximum ${data.maxRewards} rewards. Thank you! Friends can still use your link.`
            : `${left} more reward${left === 1 ? '' : 's'} available.`}
        </Text>
      </Card>

      <SectionTitle title="Businesses you referred" />
      {data.referrals.length === 0 ? (
        <Card><Empty icon="people-outline" title="No referrals yet" text="When someone signs up with your link, they appear here." /></Card>
      ) : (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {data.referrals.map((r, i) => (
            <View key={i} style={{ padding: 14, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontWeight: '700', color: colors.ink, flex: 1 }} numberOfLines={1}>{r.businessName}</Text>
                {r.rewardDays > 0 && <Text style={{ color: colors.brand, fontWeight: '800' }}>+{r.rewardDays} days</Text>}
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: colors.inkMuted, fontSize: 12 }}>
                  Joined {new Date(r.joinedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </Text>
                <Text style={{ fontSize: 11, fontWeight: '700', color: STATUS[r.status].fg, backgroundColor: STATUS[r.status].bg,
                  paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' }}>{STATUS[r.status].label}</Text>
              </View>
            </View>
          ))}
        </Card>
      )}
      <Text style={{ color: colors.inkMuted, fontSize: 12, textAlign: 'center', paddingHorizontal: 8 }}>
        Extra days are added to your current free trial or plan. If your trial has ended, they start from the day you earn them.
      </Text>
    </ScrollView>
  );
}
