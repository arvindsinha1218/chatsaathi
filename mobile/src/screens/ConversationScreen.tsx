import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRoute, type RouteProp } from '@react-navigation/native';
import { useAppNavigation, type RootParams } from '../navigation';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { api, type Conversation, type Message } from '../lib/api';
import { useAuth } from '../lib/auth';
import { clockTime, displayPhone } from '../lib/format';
import { colors } from '../lib/theme';
import { ErrorNote } from '../components/ui';
import { ReportReplyLink } from '../components/ReportReply';
import { intentLabel, languageName, TemperatureBadge } from '../components/aiInsights';

function Ticks({ status }: { status: string | null }) {
  if (status === 'READ') return <Ionicons name="checkmark-done" size={14} color="#0ea5e9" />;
  if (status === 'DELIVERED') return <Ionicons name="checkmark-done" size={14} color={colors.inkMuted} />;
  if (status === 'SENT') return <Ionicons name="checkmark" size={14} color={colors.inkMuted} />;
  if (status === 'FAILED') return <Ionicons name="close-circle" size={14} color={colors.danger} />;
  return <Ionicons name="time-outline" size={13} color={colors.inkMuted} />;
}

function Bubble({ m }: { m: Message }) {
  const inbound = m.direction === 'INBOUND';
  const system = m.senderType === 'SYSTEM' && !inbound;
  const bg = inbound ? colors.card : system ? colors.saffronSoft : colors.bubbleOut;
  const label = system ? 'Automatic message' : m.senderType === 'AI' ? 'AI assistant' : m.senderType === 'AGENT' ? 'Team' : null;
  return (
    <View style={{ alignItems: inbound ? 'flex-start' : 'flex-end', marginVertical: 3 }}>
      <View style={{ maxWidth: '82%', backgroundColor: bg, borderRadius: 14, borderTopLeftRadius: inbound ? 4 : 14, borderTopRightRadius: inbound ? 14 : 4, paddingHorizontal: 12, paddingVertical: 8 }}>
        {label && <Text style={{ fontSize: 11, fontWeight: '700', marginBottom: 2, color: system ? '#b45309' : m.senderType === 'AI' ? colors.brand : colors.sky }}>{label}</Text>}
        <Text style={{ fontSize: 15, color: colors.ink, lineHeight: 20 }}>{m.content}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 3 }}>
          <Text style={{ fontSize: 11, color: colors.inkMuted }}>{clockTime(m.createdAt)}</Text>
          {!inbound && <Ticks status={m.deliveryStatus} />}
        </View>
        {m.deliveryStatus === 'FAILED' && m.errorMessage ? <Text style={{ fontSize: 11, color: colors.danger, marginTop: 2 }}>Not delivered: {m.errorMessage}</Text> : null}
      </View>
      {m.senderType === 'AI' && <ReportReplyLink target={{ messageId: m.id }} />}
    </View>
  );
}

export default function ConversationScreen() {
  const { id } = useRoute<RouteProp<RootParams, 'Conversation'>>().params;
  const navigation = useAppNavigation();
  const { user } = useAuth();
  const [conv, setConv] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [reply, setReply] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const listRef = useRef<FlatList<Message>>(null);

  const load = useCallback(async () => {
    try {
      const [c, m] = await Promise.all([api<Conversation>(`/conversations/${id}`), api<Message[]>(`/conversations/${id}/messages`)]);
      setConv(c);
      setMessages(m);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);

  useFocusEffect(useCallback(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]));

  useEffect(() => {
    if (messages.length) setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 50);
  }, [messages.length]);

  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const send = async () => {
    if (!reply.trim()) return;
    setSending(true);
    await act(() => api(`/conversations/${id}/reply`, { method: 'POST', body: { text: reply.trim() } }));
    setReply('');
    setSending(false);
  };

  const title = conv ? conv.contactName || displayPhone(conv.contactPhone) : 'Conversation';
  const headerAction = conv ? (
    conv.aiEnabled
      ? <Pressable onPress={() => act(() => api(`/conversations/${id}/assign`, { method: 'PUT', body: { userId: user?.id } }))} hitSlop={8} style={{ paddingHorizontal: 12 }}>
          <Text style={{ color: colors.brand, fontWeight: '700' }}>Take over</Text>
        </Pressable>
      : <Pressable onPress={() => act(() => api(`/conversations/${id}/ai`, { method: 'PUT', body: { enabled: true } }))} hitSlop={8} style={{ paddingHorizontal: 12 }}>
          <Text style={{ color: colors.brand, fontWeight: '700' }}>Hand to AI</Text>
        </Pressable>
  ) : null;

  useLayoutEffect(() => {
    navigation.setOptions({ title, headerRight: () => headerAction });
  });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.chat }} edges={['bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
        {conv && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <Ionicons name={conv.aiEnabled ? 'sparkles' : 'person'} size={14} color={conv.aiEnabled ? colors.brand : '#b45309'} />
            <Text style={{ flex: 1, fontSize: 13, color: colors.inkMuted }} numberOfLines={1}>
              {conv.aiEnabled ? 'AI is replying' : 'Your team is replying'} · {displayPhone(conv.contactPhone)}{languageName(conv.language) ? ` · ${languageName(conv.language)}` : ''}
            </Text>
            {conv.status !== 'CLOSED'
              ? <Pressable onPress={() => act(() => api(`/conversations/${id}/status`, { method: 'PUT', body: { status: 'CLOSED' } }))} hitSlop={8}><Text style={{ fontSize: 13, fontWeight: '600', color: colors.inkMuted }}>Close</Text></Pressable>
              : <Pressable onPress={() => act(() => api(`/conversations/${id}/status`, { method: 'PUT', body: { status: 'OPEN' } }))} hitSlop={8}><Text style={{ fontSize: 13, fontWeight: '600', color: colors.brand }}>Reopen</Text></Pressable>}
          </View>
        )}
        {conv && (conv.summary || conv.leadTemperature || intentLabel(conv.lastIntent)) ? (
          <Pressable onPress={() => setMemoryOpen((v) => !v)} accessibilityLabel="What the AI remembers"
            style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: colors.brandSoft, borderBottomWidth: 1, borderBottomColor: colors.brandBorder }}>
            <Ionicons name="bulb-outline" size={15} color={colors.brand} style={{ marginTop: 1 }} />
            <View style={{ flex: 1, gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: colors.brand }}>AI memory</Text>
                <TemperatureBadge value={conv.leadTemperature} />
                {intentLabel(conv.lastIntent) ? <Text style={{ fontSize: 12, color: colors.inkMuted }}>· {intentLabel(conv.lastIntent)}</Text> : null}
              </View>
              {conv.summary ? <Text style={{ fontSize: 13, color: colors.ink, lineHeight: 18 }} numberOfLines={memoryOpen ? undefined : 2}>{conv.summary}</Text> : null}
            </View>
            {conv.summary ? <Ionicons name={memoryOpen ? 'chevron-up' : 'chevron-down'} size={14} color={colors.inkMuted} style={{ marginTop: 2 }} /> : null}
          </Pressable>
        ) : null}
        {error ? <View style={{ padding: 12, paddingBottom: 0 }}><ErrorNote message={error} /></View> : null}
        <FlatList ref={listRef} data={messages} keyExtractor={(m) => m.id} renderItem={({ item }) => <Bubble m={item} />}
          contentContainerStyle={{ padding: 12 }} onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })} />
        {conv && (conv.serviceWindowOpen ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 10, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border }}>
            <TextInput value={reply} onChangeText={setReply} multiline placeholder={conv.aiEnabled ? 'Reply (takes over from the AI)' : 'Type a reply'} placeholderTextColor="#9aa9a4"
              style={{ flex: 1, maxHeight: 120, backgroundColor: colors.canvas, borderRadius: 20, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10, fontSize: 15, color: colors.ink }} />
            <Pressable onPress={send} disabled={sending || !reply.trim()} accessibilityLabel="Send"
              style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', opacity: sending || !reply.trim() ? 0.5 : 1 }}>
              <Ionicons name="send" size={18} color="#fff" />
            </Pressable>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: 8, padding: 14, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border }}>
            <Ionicons name="lock-closed-outline" size={16} color={colors.inkMuted} />
            <Text style={{ flex: 1, fontSize: 13, color: colors.inkMuted }}>The 24-hour reply window has closed. WhatsApp only allows approved templates until the customer writes again.</Text>
          </View>
        ))}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
