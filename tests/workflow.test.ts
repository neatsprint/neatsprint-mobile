import { describe, expect, it } from 'vitest';

import { allowedTransitions, canTransition } from '@/lib/workflow';

describe('status transitions', () => {
  it('mirrors the task service map', () => {
    expect(allowedTransitions('TODO')).toEqual(['IN_PROGRESS', 'BLOCKED']);
    expect(allowedTransitions('IN_PROGRESS')).toContain('DONE');
    expect(allowedTransitions('DONE')).toEqual(['IN_PROGRESS']);
  });

  it('rejects moves the API would reject', () => {
    expect(canTransition('TODO', 'DONE')).toBe(false);
    expect(canTransition('BLOCKED', 'IN_REVIEW')).toBe(false);
    expect(canTransition('IN_REVIEW', 'DONE')).toBe(true);
  });
});
