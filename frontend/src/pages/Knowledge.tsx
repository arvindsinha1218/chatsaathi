import { useCallback, useEffect, useState, type DragEvent, type FormEvent } from 'react';
import { BookOpen, Bot, Eye, EyeOff, FileText, HelpCircle, Layers, RefreshCw, SendHorizontal, Sparkles, Trash2, UploadCloud } from 'lucide-react';
import { languageName } from '../components/aiInsights';
import { api, timeAgo, type KnowledgeDoc } from '../api';
import { EmptyState, ErrorNote, PageHeader, Spinner, StatusBadge, SuccessNote } from '../components/ui';

type TestResult = {
  reply: string | null;
  intent: string;
  confidence: number;
  handover_required: boolean;
  would_hand_over: boolean;
  knowledge_chunks_used: number;
  lead_detected: boolean;
  language: string | null;
  lead_temperature: 'HOT' | 'WARM' | 'COLD' | null;
};

const TYPE_ICON: Record<string, typeof FileText> = { PDF: FileText, FAQ: HelpCircle, TEXT: BookOpen };

type AiStatus = { provider: string; model: string; configured: boolean };
const PROVIDER_NAME: Record<string, string> = { gemini: 'Google Gemini', openai: 'OpenAI' };

export default function Knowledge() {
  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<'faq' | 'text' | 'file'>('faq');
  const [faq, setFaq] = useState({ question: '', answer: '' });
  const [text, setText] = useState({ title: '', content: '' });
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState<{ id: string; chunks: string[] } | null>(null);
  const [testMsg, setTestMsg] = useState('');
  const [asked, setAsked] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [testing, setTesting] = useState(false);

  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);

  const load = useCallback(() => {
    api<KnowledgeDoc[]>('/knowledge/documents').then(setDocs).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  useEffect(() => {
    api<AiStatus>('/ai/status').then(setAiStatus).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!docs.some((d) => d.processingStatus === 'PROCESSING')) return;
    const t = setTimeout(load, 3000);
    return () => clearTimeout(t);
  }, [docs, load]);

  const run = async (fn: () => Promise<unknown>, success: string) => {
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(success);
      load();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (tab === 'faq') {
      if (await run(() => api('/knowledge/faq', { method: 'POST', body: faq }), 'FAQ added. It will be ready in a few seconds.')) setFaq({ question: '', answer: '' });
    } else if (tab === 'text') {
      if (await run(() => api('/knowledge/text', { method: 'POST', body: text }), 'Information added.')) setText({ title: '', content: '' });
    } else if (file) {
      const fd = new FormData();
      fd.append('file', file);
      if (await run(() => api('/knowledge/documents', { method: 'POST', body: fd }), `${file.name} uploaded and processing.`)) setFile(null);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) setFile(f);
  };

  const showPreview = async (id: string) => {
    if (preview?.id === id) return setPreview(null);
    try {
      setPreview({ id, chunks: await api<string[]>(`/knowledge/preview?documentId=${id}`) });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const test = async (e: FormEvent) => {
    e.preventDefault();
    if (!testMsg.trim()) return;
    setTesting(true);
    setTestResult(null);
    setAsked(testMsg);
    setError(null);
    try {
      setTestResult(await api<TestResult>('/ai/test', { method: 'POST', body: { message: testMsg } }));
      setTestMsg('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setTesting(false);
    }
  };

  const ready = docs.filter((d) => d.processingStatus === 'READY').length;
  const sections = docs.reduce((n, d) => n + d.chunkCount, 0);

  return (
    <div>
      <PageHeader
        title="Knowledge Base"
        subtitle="The assistant answers only from what you add here."
        actions={<button className="btn-secondary" onClick={() => run(() => api('/knowledge/reindex', { method: 'POST' }), 'Reindexing started.')}><RefreshCw className="h-4 w-4" /> Reindex all</button>}
      />
      <ErrorNote message={error} />
      <SuccessNote message={notice} />

      <div className="mb-6 grid grid-cols-3 gap-2 sm:gap-3">
        {[
          { label: 'Sources', value: docs.length, icon: BookOpen },
          { label: 'Ready', value: ready, icon: Sparkles },
          { label: 'Sections learned', value: sections, icon: Layers },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="card flex items-center gap-3 p-3 sm:p-4">
            <span className="hidden h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 sm:inline-flex"><Icon className="h-5 w-5" /></span>
            <div>
              <div className="font-display text-2xl font-bold tabular-nums leading-none">{value}</div>
              <div className="mt-1 text-xs text-ink-500">{label}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <form onSubmit={add} className="card p-4 sm:p-6">
            <div className="mb-5 flex gap-1 rounded-xl bg-slate-100 p-1">
              {([['faq', 'FAQ'], ['text', 'Text'], ['file', 'File']] as const).map(([k, l]) => (
                <button type="button" key={k} onClick={() => setTab(k)} className={`tab flex-1 ${tab === k ? 'tab-active' : ''}`}>{l}</button>
              ))}
            </div>
            {tab === 'faq' && (
              <div className="space-y-4">
                <div><label className="label" htmlFor="faq-q">Question</label><input id="faq-q" className="input" required placeholder="What are your consultation fees?" value={faq.question} onChange={(e) => setFaq({ ...faq, question: e.target.value })} /></div>
                <div><label className="label" htmlFor="faq-a">Answer</label><textarea id="faq-a" className="input" required rows={3} placeholder="General consultation is ₹500. Specialist consultation is ₹800." value={faq.answer} onChange={(e) => setFaq({ ...faq, answer: e.target.value })} /></div>
              </div>
            )}
            {tab === 'text' && (
              <div className="space-y-4">
                <div><label className="label" htmlFor="kt-title">Title</label><input id="kt-title" className="input" required placeholder="Course fees 2026" value={text.title} onChange={(e) => setText({ ...text, title: e.target.value })} /></div>
                <div><label className="label" htmlFor="kt-body">Content</label><textarea id="kt-body" className="input" required rows={7} placeholder="Paste course details, price lists, policies or timings." value={text.content} onChange={(e) => setText({ ...text, content: e.target.value })} /></div>
              </div>
            )}
            {tab === 'file' && (
              <label
                htmlFor="kb-file"
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${dragging ? 'border-brand-500 bg-brand-50' : 'border-slate-200 hover:border-brand-300 hover:bg-slate-50'}`}
              >
                <UploadCloud className="h-9 w-9 text-brand-500" />
                <div className="mt-3 font-semibold">{file ? file.name : 'Drop a file here or click to browse'}</div>
                <div className="mt-1 text-xs text-ink-500">PDF (Growth plan and above), TXT, MD or CSV · up to 10 MB</div>
                <input id="kb-file" type="file" accept=".pdf,.txt,.md,.csv" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              </label>
            )}
            <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-ink-500">Start with your 10 most common customer questions.</p>
              <button className="btn-primary w-full whitespace-nowrap sm:w-auto" disabled={tab === 'file' && !file}>Add to knowledge base</button>
            </div>
          </form>

          <div className="card overflow-hidden">
            <div className="border-b border-slate-100 px-6 py-4 font-semibold">Sources</div>
            {docs.length === 0 ? (
              <EmptyState icon={BookOpen} title="Nothing added yet" text="Add an FAQ, paste some text or upload a brochure to teach the assistant about your business." />
            ) : (
              <ul className="divide-y divide-slate-100">
                {docs.map((d) => {
                  const Icon = TYPE_ICON[d.sourceType] ?? FileText;
                  return (
                    <li key={d.id} className="px-6 py-4">
                      <div className="flex flex-wrap items-center gap-4">
                        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-ink-600"><Icon className="h-5 w-5" /></span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-semibold">{d.fileName}</div>
                          <div className="text-xs text-ink-500">{d.sourceType} · {d.chunkCount} sections · added {timeAgo(d.createdAt)}</div>
                        </div>
                        <StatusBadge status={d.processingStatus} />
                        <div className="flex gap-1">
                          <button className="btn-ghost px-2.5" onClick={() => showPreview(d.id)} title="Preview" aria-label="Preview">
                            {preview?.id === d.id ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                          <button className="btn-ghost px-2.5 hover:text-red-600" title="Delete" aria-label="Delete"
                            onClick={() => window.confirm(`Delete ${d.fileName}?`) && run(() => api(`/knowledge/documents/${d.id}`, { method: 'DELETE' }), 'Deleted.')}>
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                      {d.errorMessage && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{d.errorMessage}</p>}
                      {preview?.id === d.id && (
                        <div className="mt-3 max-h-72 space-y-2 overflow-y-auto rounded-xl bg-slate-50 p-4 text-xs leading-relaxed text-ink-700">
                          {preview.chunks.length === 0 ? 'No extracted content yet.' : preview.chunks.map((c, i) => <p key={i} className="whitespace-pre-wrap rounded-lg bg-white p-3 shadow-sm">{c}</p>)}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        <form onSubmit={test} className="card flex flex-col overflow-hidden xl:sticky xl:top-9 xl:max-h-[calc(100vh-4.5rem)]">
          <div className="flex items-center gap-3 bg-brand-700 px-5 py-4 text-white">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/15"><Bot className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">Test your assistant</div>
              <div className="truncate text-xs text-brand-100">
                {aiStatus
                  ? aiStatus.configured
                    ? `Powered by ${PROVIDER_NAME[aiStatus.provider] ?? aiStatus.provider} · ${aiStatus.model}`
                    : `${PROVIDER_NAME[aiStatus.provider] ?? aiStatus.provider} key not set`
                  : 'Ask what a customer would ask'}
              </div>
            </div>
            {aiStatus && (
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${aiStatus.configured ? 'bg-brand-300' : 'bg-saffron-400'}`} title={aiStatus.configured ? 'AI connected' : 'AI not configured'} />
            )}
          </div>
          <div className="chat-wallpaper min-h-[300px] flex-1 space-y-2 overflow-y-auto p-4">
            {!asked && <div className="mx-auto mt-16 max-w-[240px] rounded-xl bg-white/90 p-4 text-center text-xs text-ink-500 shadow-sm">Try “What courses do you offer?” or “Are you open on Sunday?”. Each test counts as one AI reply.</div>}
            {asked && <div className="flex justify-start"><div className="max-w-[85%] rounded-xl rounded-tl-sm bg-white px-3 py-2 text-sm shadow-sm">{asked}</div></div>}
            {testing && <div className="flex justify-end"><div className="flex items-center gap-2 rounded-xl rounded-tr-sm bg-bubble-out px-3 py-2 text-sm text-ink-500 shadow-sm"><Spinner /> Thinking…</div></div>}
            {testResult && (
              <>
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-xl rounded-tr-sm bg-bubble-out px-3 py-2 text-sm shadow-sm">
                    <div className="mb-0.5 flex items-center gap-1 text-[11px] font-bold text-brand-700"><Bot className="h-3 w-3" /> AI assistant</div>
                    {testResult.reply || <em className="text-ink-500">(no reply)</em>}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 text-xs">
                  <div className="rounded-lg bg-white/90 p-2"><div className="text-ink-500">Confidence</div><div className="font-semibold">{Math.round(testResult.confidence * 100)}%</div></div>
                  <div className="rounded-lg bg-white/90 p-2"><div className="text-ink-500">Intent</div><div className="truncate font-semibold">{testResult.intent.replace(/_/g, ' ').toLowerCase()}</div></div>
                  <div className="rounded-lg bg-white/90 p-2"><div className="text-ink-500">Sources used</div><div className="font-semibold">{testResult.knowledge_chunks_used}</div></div>
                  <div className="rounded-lg bg-white/90 p-2"><div className="text-ink-500">Lead detected</div><div className="font-semibold">{testResult.lead_detected ? (testResult.lead_temperature ? `Yes · ${testResult.lead_temperature.charAt(0)}${testResult.lead_temperature.slice(1).toLowerCase()}` : 'Yes') : 'No'}</div></div>
                  <div className="col-span-2 rounded-lg bg-white/90 p-2"><div className="text-ink-500">Language</div><div className="font-semibold">{languageName(testResult.language) ?? 'Not detected'}</div></div>
                </div>
                {testResult.would_hand_over && (
                  <div className="rounded-lg border border-saffron-100 bg-saffron-50 p-3 text-xs text-saffron-600">
                    On WhatsApp this would go to your team instead, because the answer is not well supported by your knowledge base.
                  </div>
                )}
              </>
            )}
          </div>
          <div className="flex items-center gap-2 border-t border-slate-100 bg-white p-3">
            <input id="ai-test" className="input rounded-full" placeholder="Type a customer question" value={testMsg} onChange={(e) => setTestMsg(e.target.value)} />
            <button className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-40" disabled={testing || !testMsg.trim()} aria-label="Ask">
              <SendHorizontal className="h-5 w-5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
