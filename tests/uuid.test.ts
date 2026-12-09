import { describe, expect, it } from 'vitest';

import { uuidv7 } from '@/lib/uuid';

const RANDOM = Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);

describe('uuidv7', () => {
  it('encodes the timestamp and version/variant bits', () => {
    const value = uuidv7(1_700_000_000_000, RANDOM);

    expect(value).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    // 0x018bcfe5 6800 is 1_700_000_000_000 in milliseconds.
    expect(value.startsWith('018bcfe5-6800-7')).toBe(true);
  });

  it('sorts by time for ids created in order', () => {
    const earlier = uuidv7(1_700_000_000_000, RANDOM);
    const later = uuidv7(1_700_000_001_000, RANDOM);

    expect(later > earlier).toBe(true);
  });

  it('requires enough random bytes', () => {
    expect(() => uuidv7(0, Uint8Array.from([1, 2, 3]))).toThrow();
  });
});
