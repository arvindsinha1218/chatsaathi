import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { api, type Subscription, type WhatsAppAccount } from '../lib/api';
import { useAuth } from '../lib/auth';
import { colors } from '../lib/theme';
import { Avatar, Badge, Card, MenuRow } from '../components/ui';
import { useAppNavigation } from '../navigation';

export default function MoreScreen() {
  const { user } = useAuth();
  const navigation = useAppNavigation();
  const [sub, setSub] = useState<Subscription | null>(null);
  const [numbers, setNumbers] = useState<WhatsAppAccount[] | null>(null);

  useFocusEffect(useCallback(() => {
    api<Subscription>('/billing/subscription').then(setSub).catch(() => undefined);
    api<WhatsAppAccount[]>('/whatsapp/numbers').then(setNumbers).catch(() => undefined);
  }, []));

  const active = numbers?.filter((n) => n.status === 'ACTIVE').length ?? 0;
  const divider = <View style={{ height: 1, backgroundColor: colors.border, marginLeft: 68 }} />;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Avatar name={user?.name} size={52} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: colors.ink }}>{user?.tenantName}</Text>
          <Text style={{ color: colors.inkMuted }} numberOfLines={1}>{user?.name} · {user?.role?.toLowerCase()}</Text>
        </View>
      </Card>

      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <MenuRow icon="logo-whatsapp" title="WhatsApp" subtitle={numbers ? (active ? `${active} number${active > 1 ? 's' : ''} live` : 'No number connected') : 'Connect your business number'}
          onPress={() => navigation.navigate('WhatsApp')} />
        {divider}
        <MenuRow icon="business-outline" title="Business & AI" subtitle="Profile, AI replies, handover, retention" onPress={() => navigation.navigate('Settings')} />
        {divider}
        <MenuRow icon="card-outline" title="Plans & billing" subtitle={sub ? `${sub.planName} plan` : 'Plan, usage and upgrades'}
          right={sub ? <Badge status={sub.status} /> : undefined} onPress={() => navigation.navigate('Billing')} />
        {divider}
        <MenuRow icon="gift-outline" title="Refer & earn" subtitle="Invite businesses, get 15 extra days each" tint={colors.saffron}
          onPress={() => navigation.navigate('Referrals')} />
      </Card>

      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <MenuRow icon="sparkles-outline" title="Test your assistant" subtitle="Ask what a customer would ask" onPress={() => navigation.navigate('Assistant')} />
        {divider}
        <MenuRow icon="person-circle-outline" title="My account" subtitle="Notifications, password, log out" onPress={() => navigation.navigate('Account')} />
      </Card>
    </ScrollView>
  );
}
