import { REQUEST_TIMEOUT_MS, TOKEN_REFRESH_SKEW_MS } from '@/lib/config';
import type { SessionUser, TokenPair } from '@/lib/types';

export interface StoredSession {
  accessToken: string;
  refreshToken: string;
  /** Epoch milliseconds. */
  expiresAt: number;
  user: SessionUser;
}

export interface ApiProblem {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  errors?: Record<string, string[]>;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly problem?: ApiProblem,
  ) {
    super(problem?.detail ?? problem?.title ?? code);
    this.name = 'ApiError';
  }
}

/** Raised when the refresh token is gone or rejected: the caller must sign in again. */
export class SessionExpiredError extends ApiError {
  constructor(problem?: ApiProblem) {
    super(401, 'session_expired', problem);
    this.name = 'SessionExpiredError';
  }
}

export interface ApiClientOptions {
  baseUrl: string;
  getSession: () => StoredSession | null;
  saveSession: (session: StoredSession) => Promise<void>;
  clearSession: () => Promise<void>;
  fetchImpl?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
  /** Called when the session was cleared because the refresh token was rejected. */
  onSessionExpired?: () => void;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  headers?: Record<string, string>;
  /** Marks the request as safe to repeat (POST /work/sync and friends). */
  idempotencyKey?: string;
  signal?: AbortSignal;
}

type Envelope<T> = { data: T; meta?: Record<string, unknown> };

function isEnvelope(value: unknown): value is Envelope<unknown> {
  return typeof value === 'object' && value !== null && 'data' in value;
}

function problemFrom(body: unknown, status: number): ApiProblem {
  if (typeof body === 'object' && body !== null) {
    const candidate = body as Record<string, unknown>;
    return {
      type: typeof candidate.type === 'string' ? candidate.type : undefined,
      title: typeof candidate.title === 'string' ? candidate.title : undefined,
      status: typeof candidate.status === 'number' ? candidate.status : status,
      detail: typeof candidate.detail === 'string' ? candidate.detail : undefined,
      code: typeof candidate.code === 'string' ? candidate.code : undefined,
      errors:
        typeof candidate.errors === 'object' && candidate.errors !== null
          ? (candidate.errors as Record<string, string[]>)
          : undefined,
    };
  }
  return { status };
}

function toSession(tokens: TokenPair, now: number): StoredSession {
  return {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAt: now + tokens.expires_in * 1000,
    user: tokens.user,
  };
}

export interface LoginResponse {
  mfa_required: true;
  mfa_token: string;
  expires_in: number;
}

export interface ApiClient {
  request: <T>(path: string, options?: RequestOptions) => Promise<T>;
  get: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) => Promise<T>;
  post: <T>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions, 'method' | 'body'>,
  ) => Promise<T>;
  patch: <T>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions, 'method' | 'body'>,
  ) => Promise<T>;
  delete: <T>(path: string, options?: Omit<RequestOptions, 'method'>) => Promise<T>;
  login: (email: string, password: string) => Promise<TokenPair | LoginResponse>;
  submitMfa: (
    mfaToken: string,
    proof: { code?: string; recoveryCode?: string },
  ) => Promise<TokenPair>;
  logout: () => Promise<void>;
  logoutEverywhere: () => Promise<void>;
  adoptSession: (tokens: TokenPair) => Promise<StoredSession>;
}

/**
 * Envelope-aware fetch client with single-flight refresh rotation.
 *
 * - Unwraps `{ data, meta }` and turns RFC 7807 bodies into `ApiError`.
 * - Refreshes proactively when the access token is old enough, and once reactively on `401`.
 * - Concurrent 401s share one refresh request, so a rotated refresh token is never replayed.
 * - A failed refresh clears the stored session and throws `SessionExpiredError`.
 * - Never logs headers, tokens or bodies.
 */
export function createApiClient(options: ApiClientOptions): ApiClient {
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? (() => Date.now());
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const baseUrl = options.baseUrl.replace(/\/+$/, '');
  let refreshInFlight: Promise<StoredSession> | null = null;

  async function parseBody(response: Response): Promise<unknown> {
    if (response.status === 204) {
      return undefined;
    }
    const text = await response.text();
    if (!text) {
      return undefined;
    }
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return text;
    }
  }

  async function send(
    path: string,
    request: RequestOptions,
    accessToken?: string,
  ): Promise<Response> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...request.headers,
    };
    if (request.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }
    if (request.idempotencyKey) {
      headers['Idempotency-Key'] = request.idempotencyKey;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const forwardAbort = () => controller.abort();
    request.signal?.addEventListener('abort', forwardAbort);

    try {
      return await fetchImpl(`${baseUrl}${path}`, {
        method: request.method ?? 'GET',
        headers,
        body: request.body === undefined ? undefined : JSON.stringify(request.body),
        signal: controller.signal,
      });
    } catch {
      const timedOut = controller.signal.aborted && !request.signal?.aborted;
      throw new ApiError(0, timedOut ? 'timeout' : 'network_error', {
        detail: timedOut ? 'The request timed out.' : 'The server could not be reached.',
      });
    } finally {
      clearTimeout(timer);
      request.signal?.removeEventListener('abort', forwardAbort);
    }
  }

  async function refresh(): Promise<StoredSession> {
    const current = options.getSession();
    if (!current) {
      throw new SessionExpiredError();
    }
    const response = await send(
      '/auth/refresh',
      { method: 'POST', body: { refresh_token: current.refreshToken }, auth: false },
      undefined,
    );
    const body = await parseBody(response);
    if (response.status === 401 || response.status === 403) {
      await options.clearSession();
      options.onSessionExpired?.();
      throw new SessionExpiredError(problemFrom(body, response.status));
    }
    if (!response.ok) {
      const problem = problemFrom(body, response.status);
      throw new ApiError(response.status, problem.code ?? 'refresh_failed', problem);
    }
    const tokens = (isEnvelope(body) ? body.data : body) as TokenPair;
    const session = toSession(tokens, now());
    await options.saveSession(session);
    return session;
  }

  function validAccessToken(session: StoredSession | null): string | null {
    if (!session) {
      return null;
    }
    return session.expiresAt - TOKEN_REFRESH_SKEW_MS > now() ? session.accessToken : null;
  }

  function refreshed(): Promise<StoredSession> {
    refreshInFlight ??= refresh().finally(() => {
      refreshInFlight = null;
    });
    return refreshInFlight;
  }

  async function request<T>(path: string, requestOptions: RequestOptions = {}): Promise<T> {
    if (requestOptions.auth === false) {
      const response = await send(path, requestOptions);
      const body = await parseBody(response);
      if (!response.ok) {
        const problem = problemFrom(body, response.status);
        throw new ApiError(response.status, problem.code ?? 'request_failed', problem);
      }
      return (isEnvelope(body) ? body.data : body) as T;
    }

    let session = options.getSession();
    let token = validAccessToken(session);
    if (!session) {
      throw new SessionExpiredError();
    }
    if (!token) {
      session = await refreshed();
      token = session.accessToken;
    }

    let response = await send(path, requestOptions, token);
    if (response.status === 401) {
      const latest = options.getSession();
      // Another request may have already rotated the token while this one was in flight.
      if (latest && latest.accessToken !== token) {
        session = latest;
      } else {
        session = await refreshed();
      }
      response = await send(path, requestOptions, session.accessToken);
    }

    const body = await parseBody(response);
    if (!response.ok) {
      if (response.status === 401) {
        await options.clearSession();
        options.onSessionExpired?.();
        throw new SessionExpiredError(problemFrom(body, response.status));
      }
      const problem = problemFrom(body, response.status);
      throw new ApiError(response.status, problem.code ?? 'request_failed', problem);
    }
    return (isEnvelope(body) ? body.data : body) as T;
  }

  return {
    request,
    get: (path, getOptions) => request(path, { ...getOptions, method: 'GET' }),
    post: (path, body, postOptions) => request(path, { ...postOptions, method: 'POST', body }),
    patch: (path, body, patchOptions) => request(path, { ...patchOptions, method: 'PATCH', body }),
    delete: (path, deleteOptions) => request(path, { ...deleteOptions, method: 'DELETE' }),

    login: (email, password) =>
      request('/auth/login', { method: 'POST', body: { email, password }, auth: false }),
    submitMfa: (mfaToken, proof) =>
      request('/auth/login/mfa', {
        method: 'POST',
        body: {
          mfa_token: mfaToken,
          ...(proof.code ? { code: proof.code } : {}),
          ...(proof.recoveryCode ? { recovery_code: proof.recoveryCode } : {}),
        },
        auth: false,
      }),

    async logout() {
      if (options.getSession()) {
        try {
          await request('/auth/logout', { method: 'POST' });
        } catch {
          // Best effort: the local wipe below is what guarantees this device is signed out.
        }
      }
      await options.clearSession();
    },

    async logoutEverywhere() {
      if (options.getSession()) {
        try {
          await request('/auth/logout-all', { method: 'POST' });
        } catch {
          // Same as logout: never leave tokens behind because the network failed.
        }
      }
      await options.clearSession();
    },

    async adoptSession(tokens) {
      const session = toSession(tokens, now());
      await options.saveSession(session);
      return session;
    },
  };
}
