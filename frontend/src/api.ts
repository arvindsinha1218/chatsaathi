// Access token lives only in memory. The refresh token is an HttpOnly cookie the browser
// sends to /api/v1/auth/* automatically, so a page reload re-authenticates via /auth/refresh.
const BASE = '/api/v1';
let accessToken: string | null = null;
let refreshing: Promise<boolean> | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export async function refreshSession(): Promise<AuthResponse | null> {
  const res = await fetch(`${BASE}/auth/refresh`, { method: 'POST', credentials: 'include' });
  if (!res.ok) return null;
  const json = await res.json();
  accessToken = json.data.accessToken;
  return json.data as AuthResponse;
}

/** Path the ChatSaathi mobile app opens for Connect with Facebook, with a single-use sign-in token after "#t=". */
export const MOBILE_CONNECT_PATH = '/m/connect';

/**
 * Trades the mobile app's single-use link for a normal web session. The token travels in the URL fragment
 * (never sent to servers or logged) and is removed from the address bar straight away.
 */
export async function redeemHandoff(token: string): Promise<AuthResponse> {
  const res = await fetch(`${BASE}/auth/handoff/redeem`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error || 'This sign-in link has expired. Go back to the ChatSaathi app and try again.');
  accessToken = json.data.accessToken;
  return json.data as AuthResponse;
}

function refreshOnce(): Promise<boolean> {
  if (!refreshing) {
    refreshing = refreshSession()
      .then((r) => r !== null)
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

type Options = { method?: string; body?: unknown };

async function rawFetch(path: string, opts: Options = {}): Promise<Response> {
  const isForm = opts.body instanceof FormData;
  const doFetch = () =>
    fetch(BASE + path, {
      method: opts.method ?? 'GET',
      credentials: 'include',
      headers: {
        ...(opts.body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: isForm ? (opts.body as FormData) : opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  let res = await doFetch();
  if (res.status === 401 && !path.startsWith('/auth/') && (await refreshOnce())) res = await doFetch();
  return res;
}

export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const res = await rawFetch(path, opts);
  if (res.status === 401 && !path.startsWith('/auth/')) {
    window.dispatchEvent(new Event('auth:expired'));
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) throw new Error(json?.error || `Request failed (${res.status})`);
  return json.data as T;
}

export async function download(path: string, filename: string) {
  const res = await rawFetch(path);
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ---- types ----
export type User = { id: string; name: string; email: string; role: string; tenantId: string; tenantName: string };
export type AuthResponse = { accessToken: string; expiresIn: number; user: User };

export type Summary = {
  messagesToday: number;
  newLeadsThisWeek: number;
  totalLeads: number;
  aiHandledPercent: number | null;
  pendingHumanReplies: number;
  openConversations: number;
  aiRepliesUsed: number;
  aiRepliesLimit: number;
};

export type Conversation = {
  id: string;
  contactId: string;
  contactName: string | null;
  contactPhone: string | null;
  optInStatus: string | null;
  status: 'OPEN' | 'HUMAN_HANDOVER' | 'CLOSED';
  aiEnabled: boolean;
  assignedTo: string | null;
  lastMessageAt: string | null;
  lastMessagePreview: string;
  serviceWindowOpen: boolean;
  /** ISO 639-1 code of the customer's language, as the AI detected it. */
  language: string | null;
  lastIntent: string | null;
  /** The AI's short memory of this conversation. */
  summary: string | null;
  /** Temperature of this contact's latest lead, if any. */
  leadTemperature: 'HOT' | 'WARM' | 'COLD' | null;
};

export type Message = {
  id: string;
  direction: 'INBOUND' | 'OUTBOUND';
  senderType: 'CUSTOMER' | 'AI' | 'AGENT' | 'SYSTEM';
  messageType: string;
  content: string | null;
  deliveryStatus: string | null;
  errorMessage: string | null;
  createdAt: string;
};

export type Lead = {
  id: string;
  contactId: string | null;
  name: string | null;
  phoneNumber: string | null;
  enquiry: string | null;
  source: string | null;
  status: string;
  notes: string | null;
  temperature: 'HOT' | 'WARM' | 'COLD';
  createdAt: string;
};

export type KnowledgeDoc = {
  id: string;
  fileName: string;
  sourceType: string;
  processingStatus: 'PROCESSING' | 'READY' | 'FAILED';
  errorMessage: string | null;
  chunkCount: number;
  createdAt: string;
};

export type WhatsAppAccount = {
  id: string;
  wabaId: string;
  phoneNumberId: string;
  displayPhoneNumber: string | null;
  status: string;
  onboardingMethod: 'MANUAL' | 'EMBEDDED_SIGNUP' | 'QUICK_CONNECT';
  createdAt: string;
};

export type Subscription = { plan: string; planName: string; status: string; currentPeriodEnd: string; usable: boolean; onlinePayments: boolean };
export type PaymentRecord = { id: string; plan: string; amountPaise: number; currency: string; status: 'PAID' | 'FAILED'; paymentId: string | null; createdAt: string; paidAt: string | null };
export type Usage = { period: string; aiRepliesUsed: number; aiRepliesLimit: number; aiTokens: number; inboundMessages: number; outboundMessages: number };
export type DailyPoint = { date: string; customer: number; ai: number; team: number };

export type Plan = {
  code: string;
  name: string;
  monthlyPricePaise: number;
  maxUsers: number;
  maxWhatsappNumbers: number;
  aiRepliesPerMonth: number;
  pdfKnowledgeBase: boolean;
};

export const rupees = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`;
export const timeAgo = (iso: string | null) => {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

export type ReferredBusiness = { businessName: string; status: 'SIGNED_UP' | 'REWARDED' | 'LIMIT_REACHED'; joinedAt: string; qualifiedAt: string | null; rewardDays: number };
export type ReferralSummary = {
  code: string; rewardDays: number; maxRewards: number; successful: number; pending: number; daysEarned: number;
  limitReached: boolean; referrals: ReferredBusiness[];
};

/** The link a business shares: opens sign-up with its referral code filled in. */
export const referralLink = (code: string) => `${window.location.origin}/register?ref=${encodeURIComponent(code)}`;
