import { describe, expect, it } from 'vitest';

import {
  elapsedLabel,
  initialStopTracker,
  reduceStop,
  STOP_SLOW_MS,
  STOP_TIMEOUT_MS,
  stopButtonBusy,
  stopMessageText,
  stopPlan,
  timerOrigin,
  type StopTracker,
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
    started_at: '2026-12-10T10:00:00+00:00',
    ended_at: null,
    elapsed_seconds: 3600,
    comment: null,
    ...overrides,
  };
}

const T0 = 1_000_000;
const ID = session().id;
const OTHER_ID = 'aaaaaaaa-aaaa-7aaa-8aaa-aaaaaaaaaaaa';

function run(events: Parameters<typeof reduceStop>[1][], start: StopTracker = initialStopTracker) {
  return events.reduce(reduceStop, start);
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

describe('stop state machine', () => {
  it('walks request -> waiting -> slow -> failed', () => {
    let state = run([{ type: 'request', sessionId: ID, now: T0 }]);
    expect(state.phase).toBe('sending');

    state = reduceStop(state, { type: 'requested', now: T0 });
    expect(state.phase).toBe('waiting');

    state = reduceStop(state, { type: 'tick', now: T0 + STOP_SLOW_MS });
    expect(state.phase).toBe('slow');

    state = reduceStop(state, { type: 'tick', now: T0 + STOP_TIMEOUT_MS });
    expect(state.phase).toBe('failed');
  });

  it('does not time out before the desktop had a chance to poll', () => {
    const state = run([
      { type: 'request', sessionId: ID, now: T0 },
      { type: 'requested', now: T0 },
      { type: 'tick', now: T0 + 21_000 },
    ]);
    expect(state.phase).toBe('slow');
    expect(state.phase).not.toBe('failed');

    const later = reduceStop(state, { type: 'tick', now: T0 + 44_000 });
    expect(later.phase).toBe('slow');
  });

  it('marks the timer stopped when the session disappears', () => {
    const state = run([
      { type: 'request', sessionId: ID, now: T0 },
      { type: 'requested', now: T0 },
      { type: 'session', sessionId: null },
    ]);
    expect(state.phase).toBe('stopped');
    expect(state.targetId).toBe(ID);
  });

  it('never carries an old Ask again state onto a new timer', () => {
    const failed = run([
      { type: 'request', sessionId: ID, now: T0 },
      { type: 'requested', now: T0 },
      { type: 'tick', now: T0 + STOP_TIMEOUT_MS },
    ]);
    expect(failed.phase).toBe('failed');

    const next = reduceStop(failed, { type: 'session', sessionId: OTHER_ID });
    expect(next).toEqual(initialStopTracker);
  });

  it('keeps its own state when the same session is still running', () => {
    const waiting = run([
      { type: 'request', sessionId: ID, now: T0 },
      { type: 'requested', now: T0 },
    ]);
    expect(reduceStop(waiting, { type: 'session', sessionId: ID })).toEqual(waiting);
  });

  it('a server-side stop shows the done state immediately', () => {
    const state = reduceStop(initialStopTracker, {
      type: 'stopped-now',
      sessionId: ID,
      now: T0,
    });
    expect(state.phase).toBe('stopped');
  });

  it('clears back to idle', () => {
    const state = run([
      { type: 'request', sessionId: ID, now: T0 },
      { type: 'requested', now: T0 },
      { type: 'session', sessionId: null },
      { type: 'clear' },
    ]);
    expect(state).toEqual(initialStopTracker);
  });
});

describe('stop messages and button', () => {
  it('explains the wait, the slow case, the offline case and the finish', () => {
    expect(stopMessageText('sending')).toContain('Asking');
    expect(stopMessageText('waiting')).toContain('20 seconds');
    expect(stopMessageText('slow')).toContain('reconnects');
    expect(stopMessageText('stopped')).toBe('Timer stopped.');
    expect(stopMessageText('failed')).toContain('Ask again');
    expect(stopMessageText('idle')).toBe('');
  });

  it('disables the button only while a stop is in flight', () => {
    expect(stopButtonBusy('idle')).toBe(false);
    expect(stopButtonBusy('sending')).toBe(true);
    expect(stopButtonBusy('waiting')).toBe(true);
    expect(stopButtonBusy('slow')).toBe(true);
    expect(stopButtonBusy('failed')).toBe(false);
    expect(stopButtonBusy('stopped')).toBe(false);
  });
});
