"use client";
const API_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");

const AUTH_SESSION_ID_KEY = "voltique:auth-session-id";
const REFRESH_RESULT_KEY = "voltique:refresh-result";
const REFRESH_LOCK_NAME = "voltique:auth-refresh";
const REFRESH_RESULT_TTL = 15_000;

let refreshPromise: Promise<string | null> | null = null;

type ApiRequestOptions = {
  auth?: boolean;
  retry?: boolean;
};

type SharedRefreshResult = {
  sessionId: string;
  previousAccessToken: string | null;
  accessToken: string;
  expiresAt: number;
};

function getStorage(): Storage | null {
  if (typeof window === "undefined") {
    return null;
  }

  if (localStorage.getItem("accessToken")) {
    return localStorage;
  }

  if (sessionStorage.getItem("accessToken")) {
    return sessionStorage;
  }

  return null;
}

export const AUTH_SESSION_UPDATED_EVENT = "voltique:auth-session-updated";

export function getAuthSessionUser(): {
  role?: string;
  email?: string;
} | null {
  if (typeof window === "undefined") {
    return null;
  }

  const storage = getStorage();

  if (!storage) {
    return null;
  }

  const rawUser = storage.getItem("user");

  if (!rawUser) {
    return null;
  }

  try {
    const user: unknown = JSON.parse(rawUser);

    if (!user || typeof user !== "object" || Array.isArray(user)) {
      return null;
    }

    return user as { role?: string; email?: string };
  } catch {
    return null;
  }
}

function getSessionId(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  return localStorage.getItem(AUTH_SESSION_ID_KEY);
}

function createSessionId(): string {
  const sessionId = crypto.randomUUID();

  localStorage.setItem(AUTH_SESSION_ID_KEY, sessionId);

  return sessionId;
}

function readSharedRefreshResult(): SharedRefreshResult | null {
  const rawResult = localStorage.getItem(REFRESH_RESULT_KEY);

  if (!rawResult) {
    return null;
  }

  try {
    const result = JSON.parse(rawResult) as SharedRefreshResult;

    if (
      typeof result.sessionId !== "string" ||
      typeof result.accessToken !== "string" ||
      typeof result.expiresAt !== "number" ||
      result.expiresAt <= Date.now()
    ) {
      localStorage.removeItem(REFRESH_RESULT_KEY);
      return null;
    }

    return result;
  } catch {
    localStorage.removeItem(REFRESH_RESULT_KEY);
    return null;
  }
}

export function saveAuthSession(
  accessToken: string,
  user: unknown,
  rememberMe: boolean,
) {
  const storage = rememberMe ? localStorage : sessionStorage;
  const otherStorage = rememberMe ? sessionStorage : localStorage;

  otherStorage.removeItem("accessToken");
  otherStorage.removeItem("user");

  localStorage.setItem(AUTH_SESSION_ID_KEY, createSessionId());
  localStorage.removeItem(REFRESH_RESULT_KEY);

  storage.setItem("accessToken", accessToken);
  storage.setItem("user", JSON.stringify(user));
  window.dispatchEvent(new Event(AUTH_SESSION_UPDATED_EVENT));
}

export function clearAuthSession() {
  if (typeof window === "undefined") return;

  localStorage.removeItem("accessToken");
  localStorage.removeItem("user");
  localStorage.removeItem(AUTH_SESSION_ID_KEY);
  localStorage.removeItem(REFRESH_RESULT_KEY);

  sessionStorage.removeItem("accessToken");
  sessionStorage.removeItem("user");
  window.dispatchEvent(new Event(AUTH_SESSION_UPDATED_EVENT));
}

async function refreshAccessToken(
  failedAccessToken: string | null,
): Promise<string | null> {
  if (!failedAccessToken) {
    return null;
  }

  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    if (!API_URL || typeof navigator === "undefined") {
      return null;
    }

    // Do not perform an uncoordinated refresh in browsers
    // that do not support the Web Locks API.
    if (!navigator.locks) {
      return null;
    }

    let sessionId = getSessionId();

    // Support sessions created before cross-tab coordination
    // was introduced.
    if (!sessionId && getStorage()) {
      sessionId = createSessionId();
    }

    if (!sessionId) {
      return null;
    }

    try {
      return await navigator.locks.request(REFRESH_LOCK_NAME, async () => {
        // A different login or logout may have happened
        // while this tab was waiting for the lock.
        if (getSessionId() !== sessionId) {
          return null;
        }

        const storage = getStorage();
        const currentAccessToken = storage?.getItem("accessToken") ?? null;

        // Another tab may already have refreshed a
        // persistent localStorage-backed session.
        if (currentAccessToken && currentAccessToken !== failedAccessToken) {
          return currentAccessToken;
        }

        // Recover the refresh result for sessionStorage-backed
        // tabs that cannot directly share their access token.
        const sharedResult = readSharedRefreshResult();

        if (
          sharedResult &&
          sharedResult.sessionId === sessionId &&
          sharedResult.previousAccessToken === failedAccessToken
        ) {
          storage?.setItem("accessToken", sharedResult.accessToken);
          return sharedResult.accessToken;
        }

        const response = await fetch(`${API_URL}/auth/refresh`, {
          method: "POST",
          credentials: "include",
        });

        if (response.status === 401 || response.status === 403) {
          if (getSessionId() === sessionId) {
            clearAuthSession();
          }

          return null;
        }

        // Network and server errors should not automatically
        // destroy an otherwise valid local session.
        if (!response.ok) {
          return null;
        }

        const data: { accessToken?: string } = await response.json();

        if (!data.accessToken || getSessionId() !== sessionId) {
          return null;
        }

        const currentStorage = getStorage();

        if (!currentStorage) {
          return null;
        }

        currentStorage.setItem("accessToken", data.accessToken);

        const sharedRefreshResult: SharedRefreshResult = {
          sessionId,
          previousAccessToken: failedAccessToken,
          accessToken: data.accessToken,
          expiresAt: Date.now() + REFRESH_RESULT_TTL,
        };

        const serializedResult = JSON.stringify(sharedRefreshResult);

        localStorage.setItem(REFRESH_RESULT_KEY, serializedResult);

        // Remove the temporary shared token after its short
        // synchronization window.
        window.setTimeout(() => {
          if (localStorage.getItem(REFRESH_RESULT_KEY) === serializedResult) {
            localStorage.removeItem(REFRESH_RESULT_KEY);
          }
        }, REFRESH_RESULT_TTL);

        return data.accessToken;
      });
    } catch {
      return null;
    }
  })();

  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

export async function apiFetch(
  path: string,
  init: RequestInit = {},
  options: ApiRequestOptions = {},
): Promise<Response> {
  if (!API_URL) {
    throw new Error("API URL is not configured.");
  }

  const { auth = true, retry = true } = options;
  const url = `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;

  const headers = new Headers(init.headers);

  const accessToken = auth
    ? (getStorage()?.getItem("accessToken") ?? null)
    : null;

  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  const response = await fetch(url, {
    ...init,
    headers,
    credentials: "include",
  });

  if (response.status !== 401 || !auth || !retry) {
    return response;
  }

  const newAccessToken = await refreshAccessToken(accessToken);

  if (!newAccessToken) {
    return response;
  }

  const retryHeaders = new Headers(init.headers);
  retryHeaders.set("Authorization", `Bearer ${newAccessToken}`);

  return fetch(url, {
    ...init,
    headers: retryHeaders,
    credentials: "include",
  });
}
