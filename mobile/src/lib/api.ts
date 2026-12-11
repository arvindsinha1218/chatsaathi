import { API_URL, WEB_APP_URL } from '../config';
import { clearRefreshToken, readRefreshToken, saveRefreshToken } from './storage';

/** API base, from src/config.ts. */
export const API_BASE = API_URL.replace(/\/+$/, '') + '/api/v1';

let accessToken: string | null = null;
let refreshing: Promise<AuthResponse | null> | null = null;
let onSignedOut: (() => void) | null = null;

export function setSignedOutHandler(fn: () => void) {
  onSignedOut = fn;
}

export function setSession(r: AuthResponse | null) {
  accessToken = r?.accessToken ?? null;
}

async function post(path: string, body: unknown): Promise<{ ok: boolean; status: number; json: any }> {
  const res = await fetch(API_BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, json };
}

/** Exchanges the stored refresh token for a new session (tokens rotate on every use). */
export function restoreSession(): Promise<AuthResponse | null> {
  if (!refreshing) {
    refreshing = (async () => {
      const token = await readRefreshToken();
      if (!token) return null;
      try {
        const r = await post('/auth/mobile/refresh', { refreshToken: token });
        if (!r.ok || !r.json?.success) {
          if (r.status === 401 || r.status === 403) await clearRefreshToken();
          return null;
        }
        const auth = r.json.data as AuthResponse;
        accessToken = auth.accessToken;
        await saveRefreshToken(auth.refreshToken);
        return auth;
      } catch {
        return null; // offline: keep the stored token for the next try
      }
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

export async function signIn(email: string, password: string): Promise<AuthResponse> {
  const r = await post('/auth/mobile/login', { email, password });
  if (!r.ok || !r.json?.success) throw new Error(r.json?.error || `Sign-in failed (${r.status})`);
  const auth = r.json.data as AuthResponse;
  accessToken = auth.accessToken;
  await saveRefreshToken(auth.refreshToken);
  return auth;
}

export type SignUpForm = { businessName: string; businessType: string; name: string; email: string; password: string; referralCode?: string };

/** Who owns a referral code (public), or null if the code does not exist. */
export async function checkReferral(code: string): Promise<string | null> {
  const res = await fetch(`${API_BASE}/auth/referral/${encodeURIComponent(code)}`);
  if (res.status === 404) return null;
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) throw new Error(json?.error || `Request failed (${res.status})`);
  return json.data.businessName as string;
}

/** Creates the business and its owner account (14-day free trial) and signs in. */
export async function signUp(form: SignUpForm): Promise<AuthResponse> {
  const r = await post('/auth/mobile/register', form);
  if (!r.ok || !r.json?.success) throw new Error(r.json?.error || `Sign-up failed (${r.status})`);
  const auth = r.json.data as AuthResponse;
  accessToken = auth.accessToken;
  await saveRefreshToken(auth.refreshToken);
  return auth;
}

export async function signOut() {
  const token = await readRefreshToken();
  accessToken = null;
  await clearRefreshToken();
  if (token) await post('/auth/mobile/logout', { refreshToken: token }).catch(() => undefined);
}

type Options = { method?: string; body?: unknown };

export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const isForm = opts.body instanceof FormData; // file uploads: fetch sets the multipart boundary itself
  const doFetch = () =>
    fetch(API_BASE + path, {
      method: opts.method ?? 'GET',
      headers: {
        ...(opts.body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: opts.body === undefined ? undefined : isForm ? (opts.body as FormData) : JSON.stringify(opts.body),
    });
  let res: Response;
  try {
    res = await doFetch();
  } catch {
    throw new Error('Cannot reach ChatSaathi. Check your internet connection.');
  }
  if (res.status === 401 && (await restoreSession())) res = await doFetch();
  if (res.status === 401) onSignedOut?.();
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) throw new Error(json?.error || `Request failed (${res.status})`);
  return json.data as T;
}

/** GET that returns plain text (e.g. the leads CSV export). */
export async function apiText(path: string): Promise<string> {
  const doFetch = () => fetch(API_BASE + path, { headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {} });
  let res = await doFetch();
  if (res.status === 401 && (await restoreSession())) res = await doFetch();
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.text();
}

// ---- types (same shapes as the web app) ----
export type User = { id: string; name: string; email: string; role: string; tenantId: string; tenantName: string };
export type AuthResponse = { accessToken: string; expiresIn: number; refreshToken: string; user: User };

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

export type AiTestResult = {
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

export type ConnectInfo = { mode: string; embeddedSignupAvailable: boolean; quickConnectAvailable: boolean; webhookUrl: string; steps: string[] };

export type Subscription = { plan: string; planName: string; status: string; currentPeriodEnd: string; usable: boolean };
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

export type BusinessProfile = {
  name: string;
  businessType: string | null;
  description: string | null;
  address: string | null;
  contactPhone: string | null;
  website: string | null;
  businessHours: string | null;
  timezone: string;
  messageRetentionDays: number;
};

export type AiSettings = {
  aiEnabled: boolean;
  customInstructions: string | null;
  handoverMessage: string | null;
  confidenceThreshold: number;
  maxHistoryMessages: number;
};

export type AiStatus = { provider: string; model: string; configured: boolean };

export const rupees = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`;

export type ReferredBusiness = { businessName: string; status: 'SIGNED_UP' | 'REWARDED' | 'LIMIT_REACHED'; joinedAt: string; qualifiedAt: string | null; rewardDays: number };
export type ReferralSummary = {
  code: string; rewardDays: number; maxRewards: number; successful: number; pending: number; daysEarned: number;
  limitReached: boolean; referrals: ReferredBusiness[];
};

/** The link a business shares: opens web sign-up with its referral code filled in. */
export const referralLink = (code: string) => `${WEB_APP_URL.replace(/\/+$/, '')}/register?ref=${encodeURIComponent(code)}`;
