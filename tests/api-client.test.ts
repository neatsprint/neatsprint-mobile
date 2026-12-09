import { describe, expect, it, vi } from 'vitest';

import {
  SessionExpiredError,
  createApiClient,
  type StoredSession,
} from '@/lib/api-client';

const user = {
  id: 'user-1',
  email: 'member@acme-labs.com',
  full_name: 'Member Person',
  tenant_id: 'tenant-1',
  roles: ['MEMBER'],
  permissions: ['task:item:view'],
};

function session(overrides: Partial<StoredSession> = {}): StoredSession {
  return {
    accessToken: 'access-1',
    refreshToken: 'refresh-1',
    expiresAt: 1_800_000_000_000,
    user,
    ...overrides,
  };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json' },
    status,
  });
}

function harness(options: {
  session?: StoredSession | null;
  now?: number;
  fetchImpl: typeof fetch;
}) {
  let current = options.session === undefined ? session() : options.session;
  const saved: StoredSession[] = [];
  let cleared = 0;
  let expired = 0;
  const client = createApiClient({
    baseUrl: 'http://gateway.test/api/v1/',
    getSession: () => current,
    saveSession: async (next) => {
      current = next;
      saved.push(next);
    },
    clearSession: async () => {
      current = null;
      cleared += 1;
    },
    onSessionExpired: () => {
      expired += 1;
    },
    fetchImpl: options.fetchImpl,
    now: () => options.now ?? 1_700_000_000_000,
    timeoutMs: 1_000,
  });
  return {
    client,
    saved,
    get current() {
      return current;
    },
    get cleared() {
      return cleared;
    },
    get expired() {
      return expired;
    },
  };
}

describe('createApiClient', () => {
  it('unwraps the envelope and sends the bearer token', async () => {
    const fetchImpl = vi.fn(async () => json({ data: { ok: true }, meta: {} }));
    const { client } = harness({ fetchImpl: fetchImpl as unknown as typeof fetch });

    const result = await client.get<{ ok: boolean }>('/tasks/my-day');

    expect(result).toEqual({ ok: true });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://gateway.test/api/v1/tasks/my-day');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer access-1');
  });

  it('turns problem details into an ApiError', async () => {
    const fetchImpl = vi.fn(async () =>
      json({ code: 'forbidden', detail: 'You cannot view this item.', status: 403 }, 403),
    );
    const { client } = harness({ fetchImpl: fetchImpl as unknown as typeof fetch });

    await expect(client.get('/tasks/backlog/1')).rejects.toMatchObject({
      name: 'ApiError',
      status: 403,
      code: 'forbidden',
      message: 'You cannot view this item.',
    });
  });

  it('refreshes proactively and persists the rotated token', async () => {
    const fetchImpl = vi.fn(async (input: string | URL | Request) => {
      if (String(input).endsWith('/auth/refresh')) {
        return json({
          data: {
            access_token: 'access-2',
            refresh_token: 'refresh-2',
            expires_in: 900,
            token_type: 'Bearer',
            user,
          },
        });
      }
      return json({ data: { ok: true } });
    });
    const { client, saved } = harness({
      session: session({ expiresAt: 1_700_000_001_000 }),
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    await client.get('/tasks/my-day');

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(saved).toHaveLength(1);
    expect(saved[0]?.accessToken).toBe('access-2');
    expect(saved[0]?.refreshToken).toBe('refresh-2');
    expect(saved[0]?.expiresAt).toBe(1_700_000_900_000);
  });

  it('refreshes once on 401 and retries with the new token', async () => {
    let taskCalls = 0;
    const fetchImpl = vi.fn(async (input: string | URL | Request) => {
      if (String(input).endsWith('/auth/refresh')) {
        return json({
          data: {
            access_token: 'access-2',
            refresh_token: 'refresh-2',
            expires_in: 900,
            user,
          },
        });
      }
      taskCalls += 1;
      return taskCalls === 1 ? json({ code: 'unauthorized' }, 401) : json({ data: { ok: true } });
    });
    const { client } = harness({ fetchImpl: fetchImpl as unknown as typeof fetch });

    await expect(client.get('/tasks/my-day')).resolves.toEqual({ ok: true });
    expect(taskCalls).toBe(2);
  });

  it('shares one refresh between concurrent 401s', async () => {
    let refreshCalls = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const fetchImpl = vi.fn(
      async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
        if (String(input).endsWith('/auth/refresh')) {
          refreshCalls += 1;
          await gate;
          return json({
            data: {
              access_token: 'access-2',
              refresh_token: 'refresh-2',
              expires_in: 900,
              user,
            },
          });
        }
        const headers = init?.headers as Record<string, string> | undefined;
        return headers?.Authorization === 'Bearer access-2'
          ? json({ data: { ok: true } })
          : json({ code: 'unauthorized' }, 401);
      },
    );
    const { client } = harness({ fetchImpl: fetchImpl as unknown as typeof fetch });

    const first = client.get('/tasks/my-day');
    const second = client.get('/tasks/work');
    await Promise.resolve();
    release();
    await expect(Promise.all([first, second])).resolves.toEqual([{ ok: true }, { ok: true }]);
    expect(refreshCalls).toBe(1);
  });

  it('clears the session and notifies when the refresh token is rejected', async () => {
    const fetchImpl = vi.fn(async (input: string | URL | Request) => {
      if (String(input).endsWith('/auth/refresh')) {
        return json({ code: 'invalid_refresh_token' }, 401);
      }
      return json({ code: 'unauthorized' }, 401);
    });
    const h = harness({
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    await expect(h.client.get('/tasks/my-day')).rejects.toBeInstanceOf(SessionExpiredError);
    expect(h.cleared).toBe(1);
    expect(h.expired).toBe(1);
  });

  it('reports a network failure without logging a body', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    const { client } = harness({ fetchImpl: fetchImpl as unknown as typeof fetch });

    await expect(client.get('/tasks/my-day')).rejects.toMatchObject({
      status: 0,
      code: 'network_error',
    });
  });

  it('returns undefined for 204 and sends no body', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 204 }));
    const { client } = harness({ fetchImpl: fetchImpl as unknown as typeof fetch });

    await expect(client.post('/auth/logout')).resolves.toBeUndefined();
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.body).toBeUndefined();
    expect(init.method).toBe('POST');
  });

  it('sends an Idempotency-Key when the call is repeat-safe', async () => {
    const fetchImpl = vi.fn(async () => json({ data: { accepted: 1 } }));
    const { client } = harness({ fetchImpl: fetchImpl as unknown as typeof fetch });

    await client.post('/work/sync', { entries: [] }, { idempotencyKey: 'batch-1' });

    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toBe('batch-1');
  });

  it('logs in without an Authorization header', async () => {
    const fetchImpl = vi.fn(async () =>
      json({ data: { mfa_required: true, mfa_token: 'challenge', expires_in: 300 } }),
    );
    const { client } = harness({ session: null, fetchImpl: fetchImpl as unknown as typeof fetch });

    await expect(client.login('member@acme-labs.com', 'secret')).resolves.toEqual({
      mfa_required: true,
      mfa_token: 'challenge',
      expires_in: 300,
    });
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
  });
});
