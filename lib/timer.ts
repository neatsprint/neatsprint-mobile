/**
 * Remote timer helpers (`P2-T11`).
 *
 * A timer started on the desktop is stopped by asking that agent to stop (it owns the idle
 * segments and the client id), while a timer started on the web has no device and is stopped
 * server-side. These pure helpers decide which and label the states; the hook does the calls.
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

export type StopMessage = 'idle' | 'sending' | 'waiting' | 'stopped' | 'offline';

/** Copy for the stop flow; kept here so the strings stay consistent across screens. */
export function stopMessageText(message: StopMessage): string {
  switch (message) {
    case 'sending':
      return 'Asking your desktop to stop…';
    case 'waiting':
      return 'Stop sent. Your desktop will stop within 20 seconds.';
    case 'stopped':
      return 'Timer stopped.';
    case 'offline':
      return 'Your desktop is offline. The timer stops when it reconnects.';
    default:
      return '';
  }
}
