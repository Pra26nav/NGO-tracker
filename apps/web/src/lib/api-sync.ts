/**
 * API Synchronization client for Black Hole Ledger
 * Seamlessly connects to FastAPI verifier-api / MongoDB Atlas persistence layer
 * via NEXT_PUBLIC_VERIFIER_API_URL with:
 *  - Configurable request timeouts (45s default to survive Render cold starts)
 *  - >3s slow-response detection ("Waking verification engine & syncing with MongoDB Atlas...")
 *  - Honest live API + MongoDB Atlas persistence tracking (never silently faking DB saves)
 */

export const VERIFIER_API_BASE = (
  process.env.NEXT_PUBLIC_VERIFIER_API_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

export const SLOW_REQUEST_THRESHOLD_MS = 3000;
export const DEFAULT_REQUEST_TIMEOUT_MS = 45000;

export interface ApiSyncSnapshot {
  activeRequests: number;
  slowRequests: number;
  isWaking: boolean;
  backendOnline: boolean | null;
  mongodbConnected: boolean;
  dbName: string | null;
  mode: "mongodb_atlas" | "in_memory_fallback" | "offline_local_only" | "checking";
  persistenceWarning: string | null;
  lastSyncedAt: string | null;
}

export interface ApiCallResult<T> {
  ok: boolean;
  data: T | null;
  persistedToAtlas: boolean;
  status?: number;
  timedOut?: boolean;
  error?: string;
}

let state: ApiSyncSnapshot = {
  activeRequests: 0,
  slowRequests: 0,
  isWaking: false,
  backendOnline: null,
  mongodbConnected: false,
  dbName: null,
  mode: "checking",
  persistenceWarning: null,
  lastSyncedAt: null,
};

type Listener = (snapshot: ApiSyncSnapshot) => void;
const listeners = new Set<Listener>();

function emitState() {
  const snapshot = { ...state };
  listeners.forEach((fn) => {
    try {
      fn(snapshot);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function getApiSyncSnapshot(): ApiSyncSnapshot {
  return { ...state };
}

export function subscribeApiSyncStatus(listener: Listener): () => void {
  listeners.add(listener);
  listener({ ...state });
  return () => {
    listeners.delete(listener);
  };
}

export function clearPersistenceWarning() {
  if (state.persistenceWarning !== null) {
    state = { ...state, persistenceWarning: null };
    emitState();
  }
}

// ── Session Auth Header Management (Bearer Token + Locked Role) ─────────
let authTokenMemory: string | null = null;
let authUserIdMemory: string | null = null;
let authRoleMemory: string | null = null;

export function setApiAuthSession(params: {
  token?: string | null;
  userId?: string | null;
  role?: string | null;
}) {
  if (params.token !== undefined) authTokenMemory = params.token;
  if (params.userId !== undefined) authUserIdMemory = params.userId;
  if (params.role !== undefined) authRoleMemory = params.role;

  if (typeof window !== "undefined") {
    try {
      if (params.token) {
        localStorage.setItem("bhl_auth_token", params.token);
      } else if (params.token === null) {
        localStorage.removeItem("bhl_auth_token");
      }
    } catch {}
  }
}

export function clearApiAuthSession() {
  authTokenMemory = null;
  authUserIdMemory = null;
  authRoleMemory = null;
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem("bhl_auth_token");
    } catch {}
  }
}

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  let token = authTokenMemory;
  let userId = authUserIdMemory;
  let role = authRoleMemory;

  if (typeof window !== "undefined") {
    try {
      if (!token) token = localStorage.getItem("bhl_auth_token");
      if (!userId || !role) {
        const rawSession = localStorage.getItem("bhl_session");
        if (rawSession) {
          const parsed = JSON.parse(rawSession);
          if (!userId && parsed?.userId) userId = parsed.userId;
          if (!role && parsed?.role) role = parsed.role;
        }
      }
    } catch {}
  }

  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (userId) headers["X-User-Id"] = userId;
  if (role) headers["X-User-Role"] = role;
  return headers;
}

export function buildVerifierUrl(endpoint: string): string {
  if (/^https?:\/\//i.test(endpoint)) return endpoint;
  const path = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  return `${VERIFIER_API_BASE}${path}`;
}

/**
 * Core fetch wrapper that:
 * - Routes to NEXT_PUBLIC_VERIFIER_API_URL
 * - Marks requests exceeding 3s as waking/slow so the UI displays a banner
 * - Enforces an AbortController timeout (default 45s for cold-start recovery)
 * - Tracks honest online / offline / Atlas persistence status
 */
export async function verifierFetch<T>(
  endpoint: string,
  options?: RequestInit,
  config?: {
    timeoutMs?: number;
    isWrite?: boolean;
    slowThresholdMs?: number;
    suppressErrorState?: boolean;
  }
): Promise<ApiCallResult<T>> {
  const timeoutMs = config?.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const slowThresholdMs = config?.slowThresholdMs ?? SLOW_REQUEST_THRESHOLD_MS;
  const isWrite = Boolean(config?.isWrite);
  const suppressErrorState = Boolean(config?.suppressErrorState);
  const url = buildVerifierUrl(endpoint);

  let markedSlow = false;
  let timedOut = false;

  state = {
    ...state,
    activeRequests: state.activeRequests + 1,
  };
  emitState();

  const slowTimer = setTimeout(() => {
    markedSlow = true;
    state = {
      ...state,
      slowRequests: state.slowRequests + 1,
      isWaking: true,
    };
    emitState();
  }, slowThresholdMs);

  const controller = new AbortController();
  const abortTimer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const res = await fetch(url, {
      ...options,
      signal: options?.signal || controller.signal,
      headers: {
        ...getAuthHeaders(),
        ...(options?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
        ...(options?.headers || {}),
      },
    });

    clearTimeout(slowTimer);
    clearTimeout(abortTimer);

    let parsed: T | null = null;
    try {
      parsed = (await res.json()) as T;
    } catch {
      parsed = null;
    }

    const nextSlow = markedSlow ? Math.max(0, state.slowRequests - 1) : state.slowRequests;
    const nextActive = Math.max(0, state.activeRequests - 1);

    if (!res.ok) {
      state = {
        ...state,
        activeRequests: nextActive,
        slowRequests: nextSlow,
        isWaking: suppressErrorState ? true : nextSlow > 0,
        persistenceWarning: isWrite
          ? `Backend returned HTTP ${res.status}. Action saved locally only — not persisted to MongoDB Atlas.`
          : state.persistenceWarning,
      };
      emitState();
      return {
        ok: false,
        data: parsed,
        persistedToAtlas: false,
        status: res.status,
        error: `HTTP ${res.status}`,
      };
    }

    // If this response is /health or /api/health, update DB status directly
    const maybeHealth = parsed as unknown as {
      status?: string;
      mongodb?: { connected?: boolean; db_name?: string; mode?: string };
    } | null;

    let nextMongo = state.mongodbConnected;
    let nextDbName = state.dbName;
    let nextMode: ApiSyncSnapshot["mode"] = state.mode;

    if (maybeHealth && typeof maybeHealth === "object" && "mongodb" in maybeHealth && maybeHealth.mongodb) {
      nextMongo = Boolean(maybeHealth.mongodb.connected);
      nextDbName = maybeHealth.mongodb.db_name || null;
      nextMode = nextMongo ? "mongodb_atlas" : "in_memory_fallback";
    } else if (state.mode === "offline_local_only") {
      nextMode = state.mongodbConnected ? "mongodb_atlas" : "checking";
    }

    const persistenceWarning =
      isWrite && !nextMongo
        ? "Saved locally & in API memory only — MongoDB Atlas is disconnected."
        : isWrite && nextMongo
        ? null
        : state.persistenceWarning;

    state = {
      ...state,
      activeRequests: nextActive,
      slowRequests: nextSlow,
      isWaking: nextSlow > 0,
      backendOnline: true,
      mongodbConnected: nextMongo,
      dbName: nextDbName,
      mode: nextMode,
      persistenceWarning,
      lastSyncedAt: new Date().toISOString(),
    };
    emitState();

    return {
      ok: true,
      data: parsed,
      persistedToAtlas: nextMongo,
      status: res.status,
    };
  } catch (err) {
    clearTimeout(slowTimer);
    clearTimeout(abortTimer);

    const nextSlow = markedSlow ? Math.max(0, state.slowRequests - 1) : state.slowRequests;
    const nextActive = Math.max(0, state.activeRequests - 1);
    const errMsg = timedOut
      ? "Verification engine request timed out (>45s)."
      : err instanceof Error
      ? err.message
      : "Network unreachable";

    if (suppressErrorState) {
      state = {
        ...state,
        activeRequests: nextActive,
        slowRequests: nextSlow,
        isWaking: true,
        mode: "checking",
      };
    } else {
      state = {
        ...state,
        activeRequests: nextActive,
        slowRequests: nextSlow,
        isWaking: nextSlow > 0,
        backendOnline: false,
        mongodbConnected: false,
        dbName: null,
        mode: "offline_local_only",
        persistenceWarning: isWrite
          ? "Backend offline — saved locally in browser only (not saved to MongoDB Atlas)."
          : state.persistenceWarning,
      };
    }
    emitState();

    return {
      ok: false,
      data: null,
      persistedToAtlas: false,
      timedOut,
      error: errMsg,
    };
  }
}

export async function checkBackendHealth(): Promise<{
  online: boolean;
  mongodbConnected: boolean;
  dbName?: string;
  mode?: string;
}> {
  const maxAttempts = 3;
  const retryDelayMs = 2500;

  if (state.mode === "offline_local_only") {
    state = {
      ...state,
      mode: "checking",
      isWaking: true,
    };
    emitState();
  }

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const isLastAttempt = attempt === maxAttempts;
    const result = await verifierFetch<{
      status: string;
      mongodb?: { connected: boolean; db_name?: string; mode?: string };
    }>("/health", undefined, {
      timeoutMs: DEFAULT_REQUEST_TIMEOUT_MS,
      slowThresholdMs: SLOW_REQUEST_THRESHOLD_MS,
      suppressErrorState: !isLastAttempt,
    });

    if (result.ok && result.data && result.data.status === "ok") {
      return {
        online: true,
        mongodbConnected: Boolean(result.data.mongodb?.connected),
        dbName: result.data.mongodb?.db_name,
        mode: result.data.mongodb?.mode,
      };
    }

    if (!isLastAttempt) {
      state = {
        ...state,
        isWaking: true,
        mode: "checking",
      };
      emitState();
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    }
  }

  state = {
    ...state,
    isWaking: false,
    backendOnline: false,
    mongodbConnected: false,
    dbName: null,
    mode: "offline_local_only",
  };
  emitState();

  return {
    online: false,
    mongodbConnected: false,
    mode: "offline_local_only",
  };
}

export async function syncLogin(params: {
  userId: string;
  email: string;
  role: string;
  password?: string;
  mode?: "LOGIN" | "SIGNUP";
  fullName?: string;
  organizationName?: string;
}) {
  const endpoint = params.mode === "SIGNUP" ? "/api/auth/register" : "/api/auth/login";
  const res = await verifierFetch<{ success: boolean; user?: any; token?: string; detail?: string }>(
    endpoint,
    {
      method: "POST",
      body: JSON.stringify({
        userId: params.userId,
        email: params.email,
        role: params.role,
        password: params.password || "",
        fullName: params.fullName,
        organizationName: params.organizationName,
      }),
    },
    { isWrite: true }
  );

  if (res.ok && res.data?.success) {
    setApiAuthSession({
      token: res.data.token || null,
      userId: res.data.user?.userId || params.userId,
      role: res.data.user?.role || params.role,
    });
  }
  return res;
}

export async function anchorProofHashWithBackend(proof: {
  hash: string;
  tenderId?: number;
  trancheId?: number;
  trancheIndex?: number;
  vendorName?: string;
  invoiceNo?: string;
  invoicedAmountInr?: number;
  semanticNullifier?: string;
  merkleRoot?: string;
  verdict?: string;
  isTampered?: boolean;
}) {
  return verifierFetch<{ success: boolean; proof?: any; detail?: any }>(
    "/api/proof-hashes",
    {
      method: "POST",
      body: JSON.stringify(proof),
    },
    { isWrite: true }
  );
}

export async function releaseTrancheWithBackend(params: {
  workProofHash: string;
  invoiceNo?: string;
  tenderId?: number;
  trancheId?: number;
  expectedAmountInr?: number;
}) {
  return verifierFetch<{ status?: string; txHash?: string; detail?: any }>(
    "/api/dashboard/release-next-tranche",
    {
      method: "POST",
      body: JSON.stringify(params),
    },
    { isWrite: true }
  );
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
  return verifierFetch<{ success: boolean; user?: any }>(
    `/api/users/${encodeURIComponent(userId)}/bank`,
    {
      method: "POST",
      body: JSON.stringify(profile),
    },
    { isWrite: true }
  );
}

export async function fetchUserActivity(userId: string) {
  const res = await verifierFetch<{
    success: boolean;
    activity?: { watchlist?: any[]; funded?: any[] };
  }>(`/api/user-activity/${encodeURIComponent(userId)}`);
  return res.ok ? res.data?.activity || null : null;
}

export async function syncUserActivity(
  userId: string,
  data: { watchlist?: any[]; funded?: any[] }
) {
  return verifierFetch<{ success: boolean }>(
    `/api/user-activity/${encodeURIComponent(userId)}`,
    {
      method: "POST",
      body: JSON.stringify(data),
    },
    { isWrite: true }
  );
}

export async function fetchHashLedger() {
  const res = await verifierFetch<{ success: boolean; entries?: any[] }>(
    "/api/hash-ledger"
  );
  return res.ok ? res.data?.entries || null : null;
}

export async function syncHashLedgerEntry(entry: any) {
  return verifierFetch<{ success: boolean; entry?: any }>(
    "/api/hash-ledger",
    {
      method: "POST",
      body: JSON.stringify(entry),
    },
    { isWrite: true }
  );
}

export async function fetchNotifications(userId?: string) {
  const query = userId ? `?userId=${encodeURIComponent(userId)}` : "";
  const res = await verifierFetch<{ success: boolean; notifications?: any[] }>(
    `/api/notifications${query}`
  );
  return res.ok ? res.data?.notifications || null : null;
}

export async function syncNotification(notification: any) {
  return verifierFetch<{ success: boolean; notification?: any }>(
    "/api/notifications",
    {
      method: "POST",
      body: JSON.stringify(notification),
    },
    { isWrite: true }
  );
}

export async function syncReadNotification(notificationId: string) {
  return verifierFetch<{ success: boolean }>(
    `/api/notifications/${encodeURIComponent(notificationId)}/read`,
    {
      method: "PUT",
    },
    { isWrite: true }
  );
}

export async function fetchBlockedTranches(tenderId?: number) {
  const query = tenderId !== undefined ? `?tenderId=${encodeURIComponent(tenderId)}` : "";
  const res = await verifierFetch<{ success: boolean; blockedTranches?: any[] }>(
    `/api/tranches/blocked${query}`
  );
  return res.ok ? res.data?.blockedTranches || null : null;
}

export async function blockTrancheWithBackend(payload: {
  tenderId: number;
  trancheId: number;
  blockedAmount: number;
  blockReason: string;
  attemptedHash?: string;
  invoiceNo?: string;
  vendorName?: string;
}) {
  return verifierFetch<{ success: boolean; blockedTranche?: any; notification?: any }>(
    "/api/tranches/block",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    { isWrite: true }
  );
}

export async function fetchTrancheAppeals(tenderId?: number) {
  const query = tenderId !== undefined ? `?tenderId=${encodeURIComponent(tenderId)}` : "";
  const res = await verifierFetch<{ success: boolean; appeals?: any[] }>(
    `/api/tranches/appeals${query}`
  );
  return res.ok ? res.data?.appeals || null : null;
}

export async function fetchFundFlow(tenderId?: number) {
  const query = tenderId !== undefined ? `?tenderId=${encodeURIComponent(tenderId)}` : "";
  const res = await verifierFetch<{
    success: boolean;
    blockedTranches?: any[];
    appeals?: any[];
    transfers?: any[];
  }>(`/api/tranches/fund-flow${query}`);
  return res.ok ? res.data || null : null;
}

export async function submitTrancheAppealWithBackend(payload: {
  tenderId: number;
  trancheId: number;
  reason: string;
  appealReason?: string;
  hash?: string;
  invoiceNo?: string;
  frozenAmount?: number;
  vendorName?: string;
}) {
  return verifierFetch<{ success: boolean; appeal?: any; notification?: any }>(
    "/api/tranches/appeal",
    {
      method: "POST",
      body: JSON.stringify({
        ...payload,
        appealReason: payload.appealReason || payload.reason,
      }),
    },
    { isWrite: true }
  );
}

export async function resolveTrancheAppealWithBackend(payload: {
  tenderId: number;
  trancheId: number;
  decision: "APPROVE" | "REJECT";
  resolutionNote?: string;
}) {
  return verifierFetch<{ success: boolean; decision?: string; appeal?: any; trancheFreeze?: any; notification?: any }>(
    "/api/tranches/appeal/resolve",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    { isWrite: true }
  );
}
