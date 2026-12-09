import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Bot, Brain, Check, CheckCheck, Clock, Hand, Lock, MessageSquareText, Phone, RotateCcw, Search, SendHorizontal, ShieldOff, UserRound, XCircle } from 'lucide-react';
import { intentLabel, LanguageBadge, languageName, TemperatureBadge } from '../components/aiInsights';
import { api, timeAgo, type Conversation, type Message } from '../api';
import { useAuth } from '../auth';
import { Avatar, EmptyState, ErrorNote, StatusBadge } from '../components/ui';

const POLL_MS = 5000;
const FILTERS = [
  { value: '', label: 'All' },
  { value: 'HUMAN_HANDOVER', label: 'Needs team' },
  { value: 'OPEN', label: 'AI' },
  { value: 'CLOSED', label: 'Closed' },
];

function Ticks({ status }: { status: string | null }) {
  if (status === 'READ') return <CheckCheck className="h-3.5 w-3.5 text-sky-500" />;
  if (status === 'DELIVERED') return <CheckCheck className="h-3.5 w-3.5 text-ink-500" />;
  if (status === 'SENT') return <Check className="h-3.5 w-3.5 text-ink-500" />;
  if (status === 'FAILED') return <XCircle className="h-3.5 w-3.5 text-red-500" />;
  return <Clock className="h-3 w-3 text-ink-500" />;
}

function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const y = new Date(); y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function Inbox() {
  const { user } = useAuth();
  const [filter, setFilter] = useState('');
  const [query, setQuery] = useState('');
  const [list, setList] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [reply, setReply] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const selected = list.find((c) => c.id === selectedId) ?? null;
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? list.filter((c) => `${c.contactName ?? ''} ${c.contactPhone ?? ''} ${c.lastMessagePreview}`.toLowerCase().includes(q)) : list;
  }, [list, query]);

  const loadList = useCallback(() => {
    api<Conversation[]>(`/conversations${filter ? `?status=${filter}` : ''}`).then(setList).catch((e) => setError(e.message));
  }, [filter]);

  const loadMessages = useCallback(() => {
    if (!selectedId) return;
    api<Message[]>(`/conversations/${selectedId}/messages`).then(setMessages).catch((e) => setError(e.message));
  }, [selectedId]);

  useEffect(() => {
    loadList();
    const t = setInterval(loadList, POLL_MS);
    return () => clearInterval(t);
  }, [loadList]);

  useEffect(() => {
    setMessages([]);
    loadMessages();
    const t = setInterval(loadMessages, POLL_MS);
    return () => clearInterval(t);
  }, [loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      loadList();
      loadMessages();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedId || !reply.trim()) return;
    setSending(true);
    await act(() => api(`/conversations/${selectedId}/reply`, { method: 'POST', body: { text: reply } }));
    setReply('');
    setSending(false);
  };

  const name = (c: Conversation) => c.contactName || `+${c.contactPhone}`;

  return (
    <div className="-mx-4 -my-6 flex h-[calc(100dvh-57px)] sm:-mx-6 lg:-mx-10 lg:-my-9 lg:h-dvh">
      {/* List */}
      <div className={`flex w-full flex-col border-r border-slate-200 bg-white md:w-[340px] md:shrink-0 ${selectedId ? 'hidden md:flex' : 'flex'}`}>
        <div className="border-b border-slate-100 px-4 pb-3 pt-5">
          <h1 className="font-display text-2xl font-bold tracking-tight">Inbox</h1>
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input id="inbox-search" className="input pl-9" placeholder="Search name, number or message" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div className="mt-3 flex gap-1 rounded-xl bg-slate-100 p-1">
            {FILTERS.map((f) => (
              <button key={f.value} onClick={() => setFilter(f.value)} className={`tab flex-1 whitespace-nowrap px-1 text-xs ${filter === f.value ? 'tab-active' : ''}`}>{f.label}</button>
            ))}
          </div>
        </div>
        <ErrorNote message={error} />
        <div className="flex-1 overflow-y-auto">
          {visible.length === 0 && (
            <EmptyState icon={MessageSquareText} title={query ? 'No matches' : 'No conversations yet'} text={query ? 'Try another name or number.' : 'Messages to your WhatsApp number appear here.'} />
          )}
          {visible.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelectedId(c.id)}
              className={`flex w-full items-start gap-3 border-b border-slate-100 px-4 py-3.5 text-left transition hover:bg-slate-50 ${c.id === selectedId ? 'bg-brand-50/70' : ''}`}
            >
              <Avatar name={c.contactName || c.contactPhone} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-semibold">{name(c)}</span>
                  <span className="shrink-0 text-[11px] text-ink-500">{timeAgo(c.lastMessageAt)}</span>
                </div>
                <div className="mt-0.5 truncate text-sm text-ink-500">{c.lastMessagePreview || 'No messages'}</div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <StatusBadge status={c.status} />
                  <TemperatureBadge value={c.leadTemperature} />
                  <LanguageBadge code={c.language} />
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Thread */}
      <div className={`min-w-0 flex-1 flex-col ${selectedId ? 'flex' : 'hidden md:flex'}`}>
        {!selected ? (
          <div className="chat-wallpaper flex flex-1 items-center justify-center">
            <div className="rounded-2xl bg-white/90 px-8 py-6 text-center shadow-soft">
              <MessageSquareText className="mx-auto h-8 w-8 text-brand-500" />
              <div className="mt-3 font-semibold">Select a conversation</div>
              <p className="mt-1 text-sm text-ink-500">Pick a customer on the left to read and reply.</p>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
              <button className="rounded-lg p-1.5 text-ink-500 hover:bg-slate-100 md:hidden" onClick={() => setSelectedId(null)} aria-label="Back">
                <ArrowLeft className="h-5 w-5" />
              </button>
              <Avatar name={selected.contactName || selected.contactPhone} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{name(selected)}</div>
                <div className="flex items-center gap-1.5 text-xs text-ink-500">
                  {selected.aiEnabled ? <><Bot className="h-3.5 w-3.5 text-brand-600" /> AI is replying</> : <><UserRound className="h-3.5 w-3.5 text-saffron-600" /> Your team is replying</>}
                  {languageName(selected.language) && <span className="truncate">· {languageName(selected.language)}</span>}
                </div>
              </div>
              <div className="flex shrink-0 gap-1 sm:gap-2">
                {selected.aiEnabled ? (
                  <button className="btn-secondary px-3 py-2" onClick={() => act(() => api(`/conversations/${selected.id}/assign`, { method: 'PUT', body: { userId: user?.id } }))}>
                    <Hand className="h-4 w-4" /> <span className="hidden sm:inline">Take over</span>
                  </button>
                ) : (
                  <button className="btn-secondary px-3 py-2" onClick={() => act(() => api(`/conversations/${selected.id}/ai`, { method: 'PUT', body: { enabled: true } }))}>
                    <Bot className="h-4 w-4" /> <span className="hidden sm:inline">Hand back to AI</span>
                  </button>
                )}
                {selected.status !== 'CLOSED' ? (
                  <button className="btn-ghost px-3" onClick={() => act(() => api(`/conversations/${selected.id}/status`, { method: 'PUT', body: { status: 'CLOSED' } }))}>Close</button>
                ) : (
                  <button className="btn-ghost px-3" onClick={() => act(() => api(`/conversations/${selected.id}/status`, { method: 'PUT', body: { status: 'OPEN' } }))}><RotateCcw className="h-4 w-4" /> Reopen</button>
                )}
              </div>
            </div>

            {selected.summary && (
              <div className="flex items-start gap-2 border-b border-brand-100 bg-brand-50/70 px-4 py-2.5 text-xs text-ink-600 xl:hidden">
                <Brain className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-600" />
                <p className="line-clamp-2"><span className="font-semibold text-brand-700">AI memory: </span>{selected.summary}</p>
              </div>
            )}

            <div className="chat-wallpaper flex-1 overflow-y-auto px-4 py-5 sm:px-8">
              <div className="mx-auto max-w-3xl space-y-1.5">
                {messages.map((m, i) => {
                  const showDay = i === 0 || dayLabel(messages[i - 1].createdAt) !== dayLabel(m.createdAt);
                  const inbound = m.direction === 'INBOUND';
                  return (
                    <div key={m.id}>
                      {showDay && (
                        <div className="my-3 flex justify-center">
                          <span className="rounded-lg bg-white/90 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-ink-500 shadow-sm">{dayLabel(m.createdAt)}</span>
                        </div>
                      )}
                      {m.senderType === 'SYSTEM' && !inbound ? (
                        <div className="flex justify-end">
                          <div className="max-w-[78%] rounded-xl rounded-tr-sm border border-saffron-100 bg-saffron-50 px-3 py-2 text-sm shadow-sm">
                            <div className="mb-0.5 text-[11px] font-bold text-saffron-600">Automatic message</div>
                            <div className="whitespace-pre-wrap break-words">{m.content}</div>
                            <div className="mt-1 flex items-center justify-end gap-1 text-[11px] text-ink-500">
                              {new Date(m.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} <Ticks status={m.deliveryStatus} />
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className={`flex ${inbound ? 'justify-start' : 'justify-end'}`}>
                          <div className={`max-w-[78%] rounded-xl px-3 py-2 text-sm shadow-sm ${inbound ? 'rounded-tl-sm bg-white' : 'rounded-tr-sm bg-bubble-out'}`}>
                            {!inbound && (
                              <div className={`mb-0.5 flex items-center gap-1 text-[11px] font-bold ${m.senderType === 'AI' ? 'text-brand-700' : 'text-sky-700'}`}>
                                {m.senderType === 'AI' ? <><Bot className="h-3 w-3" /> AI assistant</> : <><UserRound className="h-3 w-3" /> Team</>}
                              </div>
                            )}
                            <div className="whitespace-pre-wrap break-words">{m.content}</div>
                            <div className="mt-1 flex items-center justify-end gap-1 text-[11px] text-ink-500">
                              {new Date(m.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                              {!inbound && <Ticks status={m.deliveryStatus} />}
                            </div>
                            {m.deliveryStatus === 'FAILED' && m.errorMessage && (
                              <div className="mt-1 rounded-md bg-red-50 px-2 py-1 text-[11px] text-red-700">Not delivered: {m.errorMessage}</div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>
            </div>

            {selected.serviceWindowOpen ? (
              <form onSubmit={send} className="flex items-center gap-2 border-t border-slate-200 bg-white px-4 py-3">
                <input
                  id="reply"
                  className="input rounded-full"
                  placeholder={selected.aiEnabled ? 'Type a reply. Sending takes over from the AI.' : 'Type a reply'}
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                />
                <button className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white transition hover:bg-brand-700 disabled:opacity-40" disabled={sending || !reply.trim()} aria-label="Send">
                  <SendHorizontal className="h-5 w-5" />
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-2.5 border-t border-slate-200 bg-white px-5 py-4 text-sm text-ink-500">
                <Lock className="h-4 w-4 shrink-0" />
                The 24-hour reply window has closed. WhatsApp only allows approved template messages until the customer writes again.
              </div>
            )}
          </>
        )}
      </div>

      {/* Contact panel */}
      {selected && (
        <aside className="hidden w-72 shrink-0 flex-col border-l border-slate-200 bg-white xl:flex">
          <div className="flex flex-col items-center border-b border-slate-100 px-6 py-8 text-center">
            <Avatar name={selected.contactName || selected.contactPhone} size="lg" />
            <div className="mt-3 font-semibold">{selected.contactName || 'Unknown name'}</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-sm text-ink-500"><Phone className="h-3.5 w-3.5" /> +{selected.contactPhone}</div>
          </div>
          <dl className="space-y-4 px-6 py-6 text-sm">
            <div className="flex items-center justify-between"><dt className="text-ink-500">Status</dt><dd><StatusBadge status={selected.status} /></dd></div>
            <div className="flex items-center justify-between"><dt className="text-ink-500">AI replies</dt><dd className="font-semibold">{selected.aiEnabled ? 'On' : 'Off'}</dd></div>
            <div className="flex items-center justify-between"><dt className="text-ink-500">Reply window</dt><dd className="font-semibold">{selected.serviceWindowOpen ? 'Open' : 'Closed'}</dd></div>
            <div className="flex items-center justify-between"><dt className="text-ink-500">Last message</dt><dd className="font-semibold">{timeAgo(selected.lastMessageAt)}</dd></div>
            {selected.language && (
              <div className="flex items-center justify-between"><dt className="text-ink-500">Language</dt><dd className="font-semibold">{languageName(selected.language)}</dd></div>
            )}
            {intentLabel(selected.lastIntent) && (
              <div className="flex items-center justify-between gap-3"><dt className="shrink-0 text-ink-500">Asking about</dt><dd className="truncate font-semibold">{intentLabel(selected.lastIntent)}</dd></div>
            )}
            {selected.leadTemperature && (
              <div className="flex items-center justify-between"><dt className="text-ink-500">Lead</dt><dd><TemperatureBadge value={selected.leadTemperature} /></dd></div>
            )}
            {selected.summary && (
              <div className="rounded-xl border border-brand-100 bg-brand-50/60 p-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-brand-700"><Brain className="h-3.5 w-3.5" /> AI memory</div>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-600">{selected.summary}</p>
              </div>
            )}
            {selected.optInStatus === 'OPTED_OUT' && (
              <div className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs text-ink-600">
                <ShieldOff className="mt-0.5 h-4 w-4 shrink-0" /> Opted out of promotional messages.
              </div>
            )}
          </dl>
          <div className="mt-auto border-t border-slate-100 p-4">
            <Link to="/leads" className="btn-secondary w-full">View leads</Link>
          </div>
        </aside>
      )}
    </div>
  );
}
