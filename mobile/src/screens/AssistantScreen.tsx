import { useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { api, type AiTestResult } from '../lib/api';
import { colors } from '../lib/theme';
import { ErrorNote } from '../components/ui';
import { ReportReplyLink } from '../components/ReportReply';
import { languageName } from '../components/aiInsights';

type Turn = { question: string; result?: AiTestResult; error?: string };

/** Ask what a customer would ask and see how the assistant would answer on WhatsApp. */
export default function Assistant() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  const ask = async () => {
    const q = text.trim();
    if (!q || busy) return;
    setText('');
    setBusy(true);
    setTurns((t) => [...t, { question: q }]);
    try {
      const result = await api<AiTestResult>('/ai/test', { method: 'POST', body: { message: q } });
      setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, result } : x)));
    } catch (e) {
      setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, error: (e as Error).message } : x)));
    } finally {
      setBusy(false);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.chat }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <ScrollView ref={scroll} contentContainerStyle={{ padding: 12, gap: 8, flexGrow: 1 }}>
        {turns.length === 0 && (
          <View style={{ margin: 24, padding: 16, backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 14 }}>
            <Text style={{ textAlign: 'center', color: colors.inkMuted, fontSize: 14 }}>
              Try “What are your fees?” or “Are you open on Sunday?”. The assistant answers only from your knowledge base. Each test counts as one AI reply.
            </Text>
          </View>
        )}
        {turns.map((t, i) => (
          <View key={i} style={{ gap: 6 }}>
            <View style={{ alignSelf: 'flex-start', maxWidth: '82%', backgroundColor: colors.card, borderRadius: 14, borderTopLeftRadius: 4, padding: 10 }}>
              <Text style={{ fontSize: 15, color: colors.ink }}>{t.question}</Text>
            </View>
            {t.error ? <ErrorNote message={t.error} /> : !t.result ? (
              <View style={{ alignSelf: 'flex-end', backgroundColor: colors.bubbleOut, borderRadius: 14, padding: 10 }}><ActivityIndicator color={colors.brand} /></View>
            ) : (
              <>
                <View style={{ alignSelf: 'flex-end', maxWidth: '82%', backgroundColor: colors.bubbleOut, borderRadius: 14, borderTopRightRadius: 4, padding: 10 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: colors.brand, marginBottom: 2 }}>AI assistant</Text>
                  <Text style={{ fontSize: 15, color: colors.ink }}>{t.result.reply || '(no reply)'}</Text>
                </View>
                <Text style={{ alignSelf: 'flex-end', fontSize: 12, color: colors.inkMuted }}>
                  Confidence {Math.round(t.result.confidence * 100)}% · {t.result.knowledge_chunks_used} sources{languageName(t.result.language) ? ` · ${languageName(t.result.language)}` : ''}{t.result.lead_detected ? ` · ${t.result.lead_temperature ? `${t.result.lead_temperature.toLowerCase()} lead` : 'lead detected'}` : ''}
                </Text>
                {!!t.result.reply && <ReportReplyLink target={{ question: t.question, answer: t.result.reply }} />}
                {t.result.would_hand_over && (
                  <View style={{ alignSelf: 'flex-end', maxWidth: '90%', backgroundColor: colors.saffronSoft, borderRadius: 10, padding: 10 }}>
                    <Text style={{ fontSize: 13, color: '#b45309' }}>On WhatsApp this would go to your team instead, because the answer is not well supported by your knowledge base.</Text>
                  </View>
                )}
              </>
            )}
          </View>
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 10, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border }}>
        <TextInput value={text} onChangeText={setText} placeholder="Type a customer question" placeholderTextColor="#9aa9a4" multiline onSubmitEditing={ask}
          style={{ flex: 1, maxHeight: 110, backgroundColor: colors.canvas, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, fontSize: 15, color: colors.ink }} />
        <Pressable onPress={ask} disabled={busy || !text.trim()} accessibilityLabel="Ask"
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', opacity: busy || !text.trim() ? 0.5 : 1 }}>
          <Ionicons name="send" size={18} color="#fff" />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
