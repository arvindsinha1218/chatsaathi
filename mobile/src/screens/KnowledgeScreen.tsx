import { useCallback, useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { errorCodes, isErrorWithCode, pick } from '@react-native-documents/picker';
import { api, type KnowledgeDoc } from '../lib/api';
import { timeAgo } from '../lib/format';
import { colors } from '../lib/theme';
import { Badge, Button, Card, Empty, ErrorNote, Field, SuccessNote, type IconName } from '../components/ui';
import { useAppNavigation } from '../navigation';

const TYPE_ICON: Record<string, IconName> = { PDF: 'document-text-outline', FAQ: 'help-circle-outline', TEXT: 'book-outline' };
type Tab = 'faq' | 'text' | 'file';
type PickedFile = { uri: string; name: string; type: string };

export default function KnowledgeScreen() {
  const navigation = useAppNavigation();
  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
  const [tab, setTab] = useState<Tab>('faq');
  const [faq, setFaq] = useState({ question: '', answer: '' });
  const [text, setText] = useState({ title: '', content: '' });
  const [file, setFile] = useState<PickedFile | null>(null);
  const [preview, setPreview] = useState<{ id: string; chunks: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setDocs(await api<KnowledgeDoc[]>('/knowledge/documents'));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Keep refreshing while something is being processed.
  useEffect(() => {
    if (!docs.some((d) => d.processingStatus === 'PROCESSING')) return;
    const t = setTimeout(load, 3000);
    return () => clearTimeout(t);
  }, [docs, load]);

  const run = async (fn: () => Promise<unknown>, success: string) => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await fn();
      setNotice(success);
      await load();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const chooseFile = async () => {
    try {
      const [f] = await pick({ type: ['application/pdf', 'text/plain', 'text/markdown', 'text/csv', 'text/comma-separated-values'] });
      if ((f.size ?? 0) > 10 * 1024 * 1024) return setError('That file is larger than 10 MB.');
      setFile({ uri: f.uri, name: f.name ?? 'document', type: f.type ?? 'application/octet-stream' });
      setError(null);
    } catch (e) {
      if (!(isErrorWithCode(e) && e.code === errorCodes.OPERATION_CANCELED)) setError((e as Error).message);
    }
  };

  const add = async () => {
    if (tab === 'faq') {
      if (!faq.question.trim() || !faq.answer.trim()) return setError('Enter a question and its answer.');
      if (await run(() => api('/knowledge/faq', { method: 'POST', body: faq }), 'FAQ added. It will be ready in a few seconds.')) setFaq({ question: '', answer: '' });
    } else if (tab === 'text') {
      if (!text.title.trim() || !text.content.trim()) return setError('Enter a title and some content.');
      if (await run(() => api('/knowledge/text', { method: 'POST', body: text }), 'Information added.')) setText({ title: '', content: '' });
    } else if (file) {
      const fd = new FormData();
      fd.append('file', { uri: file.uri, name: file.name, type: file.type } as unknown as Blob);
      if (await run(() => api('/knowledge/documents', { method: 'POST', body: fd }), `${file.name} uploaded and processing.`)) setFile(null);
    }
  };

  const showPreview = async (id: string) => {
    if (preview?.id === id) return setPreview(null);
    try {
      setPreview({ id, chunks: await api<string[]>(`/knowledge/preview?documentId=${id}`) });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const remove = (d: KnowledgeDoc) =>
    Alert.alert('Delete source?', `${d.fileName} will no longer be used by the assistant.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => run(() => api(`/knowledge/documents/${d.id}`, { method: 'DELETE' }), 'Deleted.') },
    ]);

  const reindex = () =>
    Alert.alert('Reindex everything?', 'Rebuilds the AI search index from all sources. Needed after switching AI provider.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reindex', onPress: () => run(() => api('/knowledge/reindex', { method: 'POST' }), 'Reindexing started.') },
    ]);

  const ready = docs.filter((d) => d.processingStatus === 'READY').length;
  const sections = docs.reduce((s, d) => s + d.chunkCount, 0);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <Text style={{ color: colors.inkMuted }}>The assistant answers only from what you add here.</Text>
        <ErrorNote message={error} />
        <SuccessNote message={notice} />

        <View style={{ flexDirection: 'row', gap: 8 }}>
          {([['Sources', docs.length], ['Ready', ready], ['Sections', sections]] as const).map(([label, value]) => (
            <Card key={label} style={{ flex: 1, padding: 12 }}>
              <Text style={{ fontSize: 22, fontWeight: '800', color: colors.ink }}>{value}</Text>
              <Text style={{ fontSize: 12, color: colors.inkMuted }}>{label}</Text>
            </Card>
          ))}
        </View>

        <Pressable onPress={() => navigation.navigate('Assistant')}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.brand, borderRadius: 16, padding: 14 }}>
          <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="sparkles" size={18} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#fff', fontWeight: '700' }}>Test your assistant</Text>
            <Text style={{ color: '#c8efdd', fontSize: 13 }}>Ask what a customer would ask</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#fff" />
        </Pressable>

        <Card style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', backgroundColor: colors.canvas, borderRadius: 12, padding: 4 }}>
            {(['faq', 'text', 'file'] as Tab[]).map((t) => (
              <Pressable key={t} onPress={() => setTab(t)} style={[{ flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' }, tab === t && { backgroundColor: colors.card }]}>
                <Text style={{ fontWeight: '700', color: tab === t ? colors.ink : colors.inkMuted }}>{t === 'faq' ? 'FAQ' : t === 'text' ? 'Text' : 'File'}</Text>
              </Pressable>
            ))}
          </View>
          {tab === 'faq' && (
            <>
              <Field label="Question" value={faq.question} onChangeText={(v) => setFaq({ ...faq, question: v })} placeholder="What are your consultation fees?" />
              <Field label="Answer" value={faq.answer} onChangeText={(v) => setFaq({ ...faq, answer: v })} multiline placeholder="General consultation is ₹500. Specialist consultation is ₹800." />
            </>
          )}
          {tab === 'text' && (
            <>
              <Field label="Title" value={text.title} onChangeText={(v) => setText({ ...text, title: v })} placeholder="Course fees 2026" />
              <Field label="Content" value={text.content} onChangeText={(v) => setText({ ...text, content: v })} multiline style={{ minHeight: 160 }}
                placeholder="Paste course details, price lists, policies or timings." />
            </>
          )}
          {tab === 'file' && (
            <Pressable onPress={chooseFile}
              style={{ borderWidth: 2, borderStyle: 'dashed', borderColor: file ? colors.brand : colors.border, borderRadius: 16, padding: 24, alignItems: 'center', backgroundColor: file ? colors.brandSoft : colors.card }}>
              <Ionicons name={file ? 'document-attach' : 'cloud-upload-outline'} size={34} color={colors.brand} />
              <Text style={{ marginTop: 8, fontWeight: '700', color: colors.ink, textAlign: 'center' }}>{file ? file.name : 'Tap to choose a file'}</Text>
              <Text style={{ marginTop: 4, fontSize: 12, color: colors.inkMuted, textAlign: 'center' }}>PDF (Growth plan and above), TXT, MD or CSV · up to 10 MB</Text>
            </Pressable>
          )}
          <Button title="Add to knowledge base" onPress={add} loading={busy} disabled={tab === 'file' && !file} />
        </Card>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: colors.ink }}>Sources</Text>
          <Pressable onPress={reindex} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="refresh" size={16} color={colors.brand} />
            <Text style={{ color: colors.brand, fontWeight: '600' }}>Reindex all</Text>
          </Pressable>
        </View>
        {docs.length === 0 ? (
          <Card><Empty icon="book-outline" title="Nothing added yet" text="Add an FAQ, paste some text or upload a brochure to teach the assistant about your business." /></Card>
        ) : (
          docs.map((d) => (
            <Card key={d.id} style={{ gap: 10, padding: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.canvas, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={TYPE_ICON[d.sourceType] ?? 'document-outline'} size={20} color={colors.inkMuted} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700', color: colors.ink }} numberOfLines={1}>{d.fileName}</Text>
                  <Text style={{ fontSize: 12, color: colors.inkMuted }}>{d.sourceType} · {d.chunkCount} sections · {timeAgo(d.createdAt)}</Text>
                </View>
                <Pressable onPress={() => showPreview(d.id)} hitSlop={8} accessibilityLabel="Preview" style={{ padding: 4 }}>
                  <Ionicons name={preview?.id === d.id ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.inkMuted} />
                </Pressable>
                <Pressable onPress={() => remove(d)} hitSlop={8} accessibilityLabel="Delete" style={{ padding: 4 }}>
                  <Ionicons name="trash-outline" size={20} color={colors.danger} />
                </Pressable>
              </View>
              <Badge status={d.processingStatus} />
              {d.errorMessage ? <Text style={{ backgroundColor: colors.dangerSoft, color: colors.danger, padding: 8, borderRadius: 8, fontSize: 12 }}>{d.errorMessage}</Text> : null}
              {preview?.id === d.id && (
                <View style={{ backgroundColor: colors.canvas, borderRadius: 12, padding: 10, gap: 8 }}>
                  {preview.chunks.length === 0
                    ? <Text style={{ fontSize: 12, color: colors.inkMuted }}>No extracted content yet.</Text>
                    : preview.chunks.map((c, i) => <Text key={i} style={{ backgroundColor: colors.card, padding: 10, borderRadius: 8, fontSize: 12, color: colors.ink }}>{c}</Text>)}
                </View>
              )}
            </Card>
          ))
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
