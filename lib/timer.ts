/**
 * Remote timer helpers (`P2-T11`).
 *
 * A timer started on the desktop is stopped by asking that agent to stop (it owns the idle
 * segments and the client id), while a timer started on the web has no device and is stopped
 * server-side. These pure helpers decide which and drive the stop state machine; the hook and the
 * card only perform calls and render.
 */
import type { WorkSession } from '@/lib/types';

export type StopPlan = 'remote' | 'server';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `remote` when a desktop agent owns the session, otherwise `server`. */
export function stopPlan(session: WorkSession | null | undefined): StopPlan {
  return session?.device_id && UUID_PATTERN.test(session.device_id) ? 'remote' : 'server';
}

/** "1h 12m" for the running card, capped at whole hours/minutes. */
export function elapsedLabel(seconds: number | null | undefined): string {
  const minutes = Math.max(0, Math.floor((seconds ?? 0) / 60));
  if (minutes < 60) {
    return `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

/** Where the timer is running, in plain words. */
export function timerOrigin(session: WorkSession | null | undefined): string {
  if (!session) {
    return '';
  }
  if (session.state === 'PAUSED') {
    return 'Paused';
  }
  return stopPlan(session) === 'remote' ? 'On your desktop' : 'On the web app';
}

export type StopPhase = 'idle' | 'sending' | 'waiting' | 'slow' | 'stopped' | 'failed';

export interface StopTracker {
  /** The session this stop belongs to; state never carries over to another timer. */
  targetId: string | null;
  phase: StopPhase;
  startedAt: number | null;
}

export const initialStopTracker: StopTracker = {
  targetId: null,
  phase: 'idle',
  startedAt: null,
};

/** After this the copy stops promising "within 20 seconds" but keeps watching. */
export const STOP_SLOW_MS = 20_000;
/** Give up watching here; the agent polls every 20 s, so allow two poll cycles plus slack. */
export const STOP_TIMEOUT_MS = 45_000;
/** How long "Timer stopped." stays before the card disappears. */
export const STOP_DONE_MS = 6_000;

export type StopEvent =
  | { type: 'request'; sessionId: string; now: number }
  | { type: 'requested'; now: number }
  | { type: 'stopped-now'; sessionId: string; now: number }
  | { type: 'failed' }
  | { type: 'tick'; now: number }
  | { type: 'session'; sessionId: string | null }
  | { type: 'clear' };

/** The whole stop state machine, pure so the edge cases are testable. */
export function reduceStop(state: StopTracker, event: StopEvent): StopTracker {
  switch (event.type) {
    case 'request':
      return { targetId: event.sessionId, phase: 'sending', startedAt: event.now };
    case 'requested':
      return state.targetId ? { ...state, phase: 'waiting' } : state;
    case 'stopped-now':
      return { targetId: event.sessionId, phase: 'stopped', startedAt: event.now };
    case 'failed':
      return state.targetId ? { ...state, phase: 'failed' } : state;
    case 'tick': {
      if (state.startedAt === null) {
        return state;
      }
      if (state.phase !== 'waiting' && state.phase !== 'slow') {
        return state;
      }
      const elapsed = event.now - state.startedAt;
      if (elapsed >= STOP_TIMEOUT_MS) {
        return { ...state, phase: 'failed' };
      }
      if (state.phase === 'waiting' && elapsed >= STOP_SLOW_MS) {
        return { ...state, phase: 'slow' };
      }
      return state;
    }
    case 'session': {
      if (!state.targetId) {
        return state;
      }
      // A different timer means this stop is history; never carry "Ask again" onto it.
      if (event.sessionId !== null && event.sessionId !== state.targetId) {
        return initialStopTracker;
      }
      if (event.sessionId === null) {
        return state.phase === 'stopped' ? state : { ...state, phase: 'stopped' };
      }
      return state;
    }
    case 'clear':
      return initialStopTracker;
    default:
      return state;
  }
}

/** Copy for the stop flow; kept here so the strings stay consistent across screens. */
export function stopMessageText(phase: StopPhase): string {
  switch (phase) {
    case 'sending':
      return 'Asking your desktop to stop…';
    case 'waiting':
      return 'Stop sent. Your desktop usually stops within 20 seconds.';
    case 'slow':
      return 'Still waiting for your desktop. It will stop when it reconnects.';
    case 'stopped':
      return 'Timer stopped.';
    case 'failed':
      return 'No answer from your desktop. Ask again, or stop the timer there.';
    default:
      return '';
  }
}

/** The Stop button is busy while a request is pending or still being watched. */
export function stopButtonBusy(phase: StopPhase): boolean {
  return phase === 'sending' || phase === 'waiting' || phase === 'slow';
}
