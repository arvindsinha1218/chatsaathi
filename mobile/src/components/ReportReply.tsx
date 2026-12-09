import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons/static';
import { api } from '../lib/api';
import { colors } from '../lib/theme';
import { Button, Chip, ErrorNote, Field } from './ui';

const REASONS = [
  { code: 'OFFENSIVE', label: 'Offensive' },
  { code: 'HARMFUL', label: 'Harmful or unsafe' },
  { code: 'INACCURATE', label: 'Wrong information' },
  { code: 'OTHER', label: 'Something else' },
] as const;

/** What is being reported: a real WhatsApp AI reply (by id) or a test-console answer (by text). */
export type ReportTarget = { messageId: string } | { question: string; answer: string };

/** Small "Report" link that opens a sheet to report an AI reply (Google Play AI-generated content policy). */
export function ReportReplyLink({ target, align = 'flex-end' }: { target: ReportTarget; align?: 'flex-start' | 'flex-end' }) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} disabled={sent} hitSlop={8} accessibilityRole="button" accessibilityLabel="Report this AI reply"
        style={{ alignSelf: align, flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 2 }}>
        <Ionicons name={sent ? 'checkmark-circle' : 'flag-outline'} size={12} color={colors.inkMuted} />
        <Text style={{ fontSize: 11, color: colors.inkMuted }}>{sent ? 'Reported' : 'Report'}</Text>
      </Pressable>
      {open && <ReportSheet target={target} onClose={() => setOpen(false)} onSent={() => { setSent(true); setOpen(false); }} />}
    </>
  );
}

function ReportSheet({ target, onClose, onSent }: { target: ReportTarget; onClose: () => void; onSent: () => void }) {
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (!reason) return setError('Choose what is wrong with the reply.');
    setBusy(true);
    setError(null);
    try {
      await api('/ai/reports', { method: 'POST', body: { ...target, reason, note: note.trim() || undefined } });
      onSent();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(10,20,17,0.45)', justifyContent: 'flex-end' }} onPress={onClose}>
          <Pressable style={{ backgroundColor: colors.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 32 }}>
            <ScrollView contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
              <Text style={{ fontSize: 18, fontWeight: '800', color: colors.ink }}>Report this AI reply</Text>
              <Text style={{ color: colors.inkMuted }}>The ChatSaathi team reviews every report. To stop a wrong answer now, fix your knowledge base or take over the chat.</Text>
              <ErrorNote message={error} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {REASONS.map((r) => <Chip key={r.code} label={r.label} active={reason === r.code} onPress={() => setReason(r.code)} />)}
              </View>
              <Field label="Details (optional)" value={note} onChangeText={setNote} multiline maxLength={1000} placeholder="What was wrong?" />
              <Button title="Send report" onPress={send} loading={busy} />
            </ScrollView>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}
