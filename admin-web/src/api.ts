// API client for the admin panel. Same backend as the customer app, but signs in through
// /auth/admin/* with its own refresh cookie, so the two apps' sessions never overlap.
const BASE = '/api/v1';
let accessToken: string | null = null;
let refreshing: Promise<boolean> | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export async function refreshSession(): Promise<AuthResponse | null> {
  const res = await fetch(`${BASE}/auth/admin/refresh`, { method: 'POST', credentials: 'include' });
  if (!res.ok) return null;
  const json = await res.json();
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

export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const doFetch = () =>
    fetch(BASE + path, {
      method: opts.method ?? 'GET',
      credentials: 'include',
      headers: {
        ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  let res = await doFetch();
  if (res.status === 401 && !path.startsWith('/auth/') && (await refreshOnce())) res = await doFetch();
  if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('auth:expired'));
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) throw new Error(json?.error || `Request failed (${res.status})`);
  return json.data as T;
}

// ---- types ----
export type User = { id: string; name: string; email: string; role: string; tenantId: string; tenantName: string };
export type AuthResponse = { accessToken: string; expiresIn: number; user: User };

export type AdminStats = {
  businesses: number;
  newBusinesses7d: number;
  usableSubscriptions: number;
  trials: number;
  paid: number;
  suspended: number;
  users: number;
  connectedNumbers: number;
  messagesToday: number;
  aiRepliesThisMonth: number;
};

export type AdminTenantRow = {
  id: string;
  name: string;
  slug: string;
  businessType: string | null;
  status: 'ACTIVE' | 'SUSPENDED';
  createdAt: string;
  ownerName: string | null;
  ownerEmail: string | null;
  userCount: number;
  plan: string | null;
  subscriptionStatus: string | null;
  periodEnd: string | null;
  subscriptionUsable: boolean;
  connectedNumbers: number;
  aiRepliesThisMonth: number;
  lastActivityAt: string | null;
};

export type AdminAuditRow = {
  id: string;
  createdAt: string;
  action: string;
  details: string | null;
  tenantId: string | null;
  tenantName: string | null;
  userEmail: string | null;
};

export type AdminUserRow = { id: string; name: string; email: string; role: string; status: string; createdAt: string };
export type AdminNumberRow = {
  id: string;
  displayPhoneNumber: string | null;
  phoneNumberId: string;
  wabaId: string;
  status: string;
  onboardingMethod: string;
  createdAt: string;
};
export type AdminSubscriptionRow = {
  id: string;
  plan: string;
  planName: string;
  status: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  createdAt: string;
};
export type AdminTenantDetail = {
  summary: AdminTenantRow;
  profile: { description: string | null; address: string | null; contactPhone: string | null; website: string | null; businessHours: string | null; timezone: string };
  users: AdminUserRow[];
  numbers: AdminNumberRow[];
  subscriptions: AdminSubscriptionRow[];
  usageThisMonth: Record<string, number>;
  counts: Record<string, number>;
  recentActivity: AdminAuditRow[];
};

export const formatDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export const timeAgo = (iso: string | null) => {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};
