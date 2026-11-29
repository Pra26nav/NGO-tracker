/**
 * API Synchronization client for Black Hole Ledger
 * Seamlessly connects to FastAPI verifier-api / MongoDB Atlas persistence layer
 * with automatic, graceful in-memory and client-side fallbacks.
 */

const API_BASE = process.env.NEXT_PUBLIC_VERIFIER_API_URL || "http://127.0.0.1:8000";

async function safeFetch<T>(endpoint: string, options?: RequestInit): Promise<T | null> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3500);

    const res = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(options?.headers || {}),
      },
    });

    clearTimeout(timeoutId);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    // Graceful offline/fallback handling
    return null;
  }
}

export async function checkBackendHealth(): Promise<{
  online: boolean;
  mongodbConnected: boolean;
  dbName?: string;
  mode?: string;
}> {
  const data = await safeFetch<{
    status: string;
    mongodb?: { connected: boolean; db_name?: string; mode?: string };
  }>("/api/health");

  if (!data || data.status !== "ok") {
    return { online: false, mongodbConnected: false };
  }

  return {
    online: true,
    mongodbConnected: Boolean(data.mongodb?.connected),
    dbName: data.mongodb?.db_name,
    mode: data.mongodb?.mode,
  };
}

export async function syncLogin(params: {
  userId: string;
  email: string;
  role: string;
  fullName?: string;
  organizationName?: string;
}) {
  return safeFetch<{ success: boolean; user?: any }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      ...params,
      password: "DemoSecurePass#2026",
    }),
  });
}

export async function syncBankProfile(
  userId: string,
  profile: {
    name?: string;
    upiId?: string;
    bankName?: string;
    accountNumber?: string;
    ifscCode?: string;
    isLinked?: boolean;
  }
) {
  return safeFetch<{ success: boolean; user?: any }>(
    `/api/users/${encodeURIComponent(userId)}/bank`,
    {
      method: "POST",
      body: JSON.stringify(profile),
    }
  );
}

export async function fetchUserActivity(userId: string) {
  const data = await safeFetch<{
    success: boolean;
    activity?: { watchlist?: any[]; funded?: any[] };
  }>(`/api/user-activity/${encodeURIComponent(userId)}`);
  return data?.activity || null;
}

export async function syncUserActivity(
  userId: string,
  data: { watchlist?: any[]; funded?: any[] }
) {
  return safeFetch<{ success: boolean }>(
    `/api/user-activity/${encodeURIComponent(userId)}`,
    {
      method: "POST",
      body: JSON.stringify(data),
    }
  );
}

export async function fetchHashLedger() {
  const data = await safeFetch<{ success: boolean; entries?: any[] }>(
    "/api/hash-ledger"
  );
  return data?.entries || null;
}

export async function syncHashLedgerEntry(entry: any) {
  return safeFetch<{ success: boolean; entry?: any }>("/api/hash-ledger", {
    method: "POST",
    body: JSON.stringify(entry),
  });
}

export async function fetchNotifications(userId?: string) {
  const query = userId ? `?userId=${encodeURIComponent(userId)}` : "";
  const data = await safeFetch<{ success: boolean; notifications?: any[] }>(
    `/api/notifications${query}`
  );
  return data?.notifications || null;
}

export async function syncNotification(notification: any) {
  return safeFetch<{ success: boolean; notification?: any }>("/api/notifications", {
    method: "POST",
    body: JSON.stringify(notification),
  });
}

export async function syncReadNotification(notificationId: string) {
  return safeFetch<{ success: boolean }>(
    `/api/notifications/${encodeURIComponent(notificationId)}/read`,
    {
      method: "PUT",
    }
  );
}
