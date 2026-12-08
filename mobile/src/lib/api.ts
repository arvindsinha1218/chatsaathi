import { Platform } from 'react-native';
import { clearRefreshToken, readRefreshToken, saveRefreshToken } from './storage';

/**
 * API base. Set EXPO_PUBLIC_API_URL for real devices and production (e.g. https://api.yourbrand.in).
 * Defaults: Android emulator reaches the host as 10.0.2.2; iOS simulator uses localhost; web uses same origin.
 */
function apiBase(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (configured) return configured.replace(/\/+$/, '') + '/api/v1';
  if (Platform.OS === 'web') return '/api/v1';
  return (Platform.OS === 'android' ? 'http://10.0.2.2:18080' : 'http://localhost:18080') + '/api/v1';
}

export const API_BASE = apiBase();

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

export async function signOut() {
  const token = await readRefreshToken();
  accessToken = null;
  await clearRefreshToken();
  if (token) await post('/auth/mobile/logout', { refreshToken: token }).catch(() => undefined);
}

type Options = { method?: string; body?: unknown };

export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const doFetch = () =>
    fetch(API_BASE + path, {
      method: opts.method ?? 'GET',
      headers: {
        ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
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
};
