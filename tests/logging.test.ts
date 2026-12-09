import { describe, expect, it } from 'vitest';

import { redactFields } from '@/lib/logging';

describe('redactFields', () => {
  it('drops tokens, passwords, emails and work content', () => {
    const safe = redactFields({
      status: 401,
      code: 'unauthorized',
      access_token: 'eyJhbGciOi...',
      refresh_token: 'secret-refresh',
      password: 'NeatSprint!2026',
      email: 'member@acme-labs.com',
      title: 'Confidential acquisition plan',
      body: 'Message body',
      Authorization: 'Bearer token',
    });

    expect(safe).toEqual({ status: 401, code: 'unauthorized' });
  });

  it('keeps only primitives', () => {
    const safe = redactFields({
      count: { nested: 1 },
      attempt: Number.NaN,
      reason: 'timeout',
      path: undefined,
    });

    expect(safe).toEqual({ attempt: Number.NaN, reason: 'timeout', path: undefined });
  });
});
