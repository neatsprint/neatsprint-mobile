import type { ItemStatus } from '@/lib/types';

/**
 * Status transitions accepted by `POST /tasks/backlog/{id}/transition` (task service
 * `TRANSITIONS`). This mirror is for UX only; the API validates again and a stale client gets a
 * `422 invalid_transition`.
 */
export const TRANSITIONS: Record<ItemStatus, ItemStatus[]> = {
  TODO: ['IN_PROGRESS', 'BLOCKED'],
  IN_PROGRESS: ['TODO', 'IN_REVIEW', 'BLOCKED', 'DONE'],
  IN_REVIEW: ['IN_PROGRESS', 'DONE', 'BLOCKED'],
  BLOCKED: ['TODO', 'IN_PROGRESS'],
  DONE: ['IN_PROGRESS'],
};

export function allowedTransitions(status: ItemStatus): ItemStatus[] {
  return TRANSITIONS[status] ?? [];
}

export function canTransition(from: ItemStatus, to: ItemStatus): boolean {
  return allowedTransitions(from).includes(to);
}
