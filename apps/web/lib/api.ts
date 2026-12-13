"use client";
const API_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
let refreshPromise: Promise<string | null> | null = null;

type ApiRequestOptions = {
  auth?: boolean;
  retry?: boolean;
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

export function saveAuthSession(
  accessToken: string,
  user: unknown,
  rememberMe: boolean,
) {
  const storage = rememberMe ? localStorage : sessionStorage;
  const otherStorage = rememberMe ? sessionStorage : localStorage;

  otherStorage.removeItem("accessToken");
  otherStorage.removeItem("user");

  storage.setItem("accessToken", accessToken);
  storage.setItem("user", JSON.stringify(user));
}

export function clearAuthSession() {
  if (typeof window === "undefined") return;

  localStorage.removeItem("accessToken");
  localStorage.removeItem("user");

  sessionStorage.removeItem("accessToken");
  sessionStorage.removeItem("user");
}

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    if (!API_URL) {
      clearAuthSession();
      return null;
    }

    try {
      const response = await fetch(`${API_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
      });

      if (!response.ok) {
        clearAuthSession();
        return null;
      }

      const data: { accessToken?: string } = await response.json();

      if (!data.accessToken) {
        clearAuthSession();
        return null;
      }

      const storage = getStorage();

      if (!storage) {
        clearAuthSession();
        return null;
      }

      storage.setItem("accessToken", data.accessToken);

      return data.accessToken;
    } catch {
      clearAuthSession();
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

  if (auth) {
    const token = getStorage()?.getItem("accessToken");

    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  const response = await fetch(url, {
    ...init,
    headers,
    credentials: "include",
  });

  if (response.status !== 401 || !auth || !retry) {
    return response;
  }

  const newAccessToken = await refreshAccessToken();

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
