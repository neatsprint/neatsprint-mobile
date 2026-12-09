import { describe, expect, it } from 'vitest';

import {
  firstName,
  formatDate,
  formatDuration,
  greeting,
  pluralise,
  todayLabel,
  typeLabel,
} from '@/lib/format';

describe('format helpers', () => {
  it('formats dates without a year when it is the current year', () => {
    const year = new Date().getFullYear();
    expect(formatDate(`${year}-12-09T10:00:00Z`)).toBe('9 Dec');
    expect(formatDate('2020-01-02T00:00:00Z')).toBe('2 Jan 2020');
  });

  it('returns null for missing or invalid dates', () => {
    expect(formatDate(null)).toBeNull();
    expect(formatDate('not-a-date')).toBeNull();
  });

  it('greets by time of day', () => {
    expect(greeting(new Date('2026-12-09T08:00:00'))).toBe('Good morning');
    expect(greeting(new Date('2026-12-09T13:00:00'))).toBe('Good afternoon');
    expect(greeting(new Date('2026-12-09T20:00:00'))).toBe('Good evening');
  });

  it('uses the first name and pluralises counts', () => {
    expect(firstName('Laksiri Fernando')).toBe('Laksiri');
    expect(firstName('  ')).toBe('');
    expect(pluralise(1, 'item')).toBe('1 item');
    expect(pluralise(2, 'item')).toBe('2 items');
    expect(pluralise(0, 'story', 'stories')).toBe('0 stories');
  });

  it('renders a weekday label and type labels', () => {
    expect(todayLabel(new Date('2026-12-09T08:00:00'))).toBe('Wednesday 9 Dec');
    expect(typeLabel('STORY')).toBe('Story');
    expect(typeLabel('CUSTOM')).toBe('CUSTOM');
  });

  it('formats work totals', () => {
    expect(formatDuration(0)).toBe('0m');
    expect(formatDuration(59)).toBe('1m');
    expect(formatDuration(45 * 60)).toBe('45m');
    expect(formatDuration(2 * 3600)).toBe('2h');
    expect(formatDuration(2 * 3600 + 15 * 60)).toBe('2h 15m');
  });
});
