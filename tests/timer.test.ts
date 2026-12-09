import { describe, expect, it } from 'vitest';

import {
  elapsedLabel,
  stopMessageText,
  stopPlan,
  timerOrigin,
} from '@/lib/timer';
import type { WorkSession } from '@/lib/types';

function session(overrides: Partial<WorkSession> = {}): WorkSession {
  return {
    id: '3f6a1c62-4a5c-7a1e-9c2b-1d0e2f3a4b5c',
    user_id: '3f6a1c62-4a5c-7a1e-9c2b-1d0e2f3a4b5d',
    item_id: null,
    project_id: null,
    sprint_id: null,
    device_id: '9d8c7b6a-5f4e-7d3c-8b2a-190817263544',
    state: 'RUNNING',
    started_at: '2026-12-09T10:00:00+00:00',
    ended_at: null,
    elapsed_seconds: 3600,
    comment: null,
    ...overrides,
  };
}

describe('stopPlan', () => {
  it('uses the desktop agent when the session carries a device id', () => {
    expect(stopPlan(session())).toBe('remote');
  });

  it('falls back to the server for web-started or malformed device ids', () => {
    expect(stopPlan(session({ device_id: null }))).toBe('server');
    expect(stopPlan(session({ device_id: 'desktop-1' }))).toBe('server');
    expect(stopPlan(null)).toBe('server');
    expect(stopPlan(undefined)).toBe('server');
  });
});

describe('elapsedLabel', () => {
  it('renders minutes under an hour and hours above', () => {
    expect(elapsedLabel(0)).toBe('0m');
    expect(elapsedLabel(59)).toBe('0m');
    expect(elapsedLabel(60)).toBe('1m');
    expect(elapsedLabel(3_600)).toBe('1h');
    expect(elapsedLabel(4_500)).toBe('1h 15m');
  });

  it('never renders a negative duration', () => {
    expect(elapsedLabel(-30)).toBe('0m');
    expect(elapsedLabel(null)).toBe('0m');
  });
});

describe('timerOrigin', () => {
  it('names where the timer runs and respects pause', () => {
    expect(timerOrigin(session())).toBe('On your desktop');
    expect(timerOrigin(session({ device_id: null }))).toBe('On the web app');
    expect(timerOrigin(session({ state: 'PAUSED' }))).toBe('Paused');
    expect(timerOrigin(null)).toBe('');
  });
});

describe('stopMessageText', () => {
  it('explains the wait, the offline case and the finish', () => {
    expect(stopMessageText('sending')).toContain('Asking');
    expect(stopMessageText('waiting')).toContain('20 seconds');
    expect(stopMessageText('offline')).toContain('reconnects');
    expect(stopMessageText('stopped')).toBe('Timer stopped.');
    expect(stopMessageText('idle')).toBe('');
  });
});
