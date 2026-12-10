import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";

/** Axios instance for the versioned Laravel API (Sanctum cookie auth for the SPA). */
export const api = axios.create({
  baseURL: "/api/v1",
  withCredentials: true,
  withXSRFToken: true,
  headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
});

export const AUTH_EXPIRED_EVENT = "auth:expired";

type RetriableConfig = InternalAxiosRequestConfig & { _csrfRetried?: boolean };

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as RetriableConfig | undefined;
    const status = error.response?.status;
    const url = config?.url ?? "";

    // 419: the session (and its CSRF token) expired while the tab was open. Fetch a fresh
    // CSRF cookie and replay once; if the user is no longer signed in, that replay returns
    // 401 and the expiry flow below sends them to the login page.
    if (status === 419 && config && !config._csrfRetried) {
      config._csrfRetried = true;
      await ensureCsrf();
      return api.request(config);
    }

    if (status === 401 && !url.startsWith("/me") && !url.startsWith("/auth/")) {
      // The server's reason travels with the event (e.g. the account was deactivated).
      window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT, { detail: (error.response?.data as ErrorBody | undefined)?.message }));
    }
    return Promise.reject(error);
  },
);

/** Fetches the CSRF cookie Sanctum needs before any state-changing SPA request. */
export async function ensureCsrf() {
  await axios.get("/sanctum/csrf-cookie", { withCredentials: true });
}

type ErrorBody = { message?: string; errors?: Record<string, string[]> };

/** Human-readable message from an API error: the first validation message, else the error message. */
export function apiError(error: unknown, fallback = "Something went wrong. Please try again."): string {
  if (error instanceof AxiosError) {
    if (error.response?.status === 419) return "Your session expired. Please sign in again.";
    const body = error.response?.data as ErrorBody | undefined;
    const firstField = body?.errors ? Object.values(body.errors)[0]?.[0] : undefined;
    return firstField ?? body?.message ?? fallback;
  }
  return error instanceof Error ? error.message : fallback;
}
