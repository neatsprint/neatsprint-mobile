import type { ItemPriority, ItemStatus } from '@/lib/types';

/** Design tokens mirror `services/neatsprint-web/src/app/globals.css` (UI_UX_DESIGN §2.2). */
export const colors = {
  canvas: '#f8fafc',
  surface: '#ffffff',
  subtle: '#f1f5f9',
  inverse: '#0f172a',
  border: '#e2e8f0',
  borderStrong: '#cbd5e1',
  textPrimary: '#0f172a',
  textSecondary: '#475569',
  textTertiary: '#94a3b8',
  textInverse: '#f8fafc',
  primary: '#4f46e5',
  primaryPressed: '#4338ca',
  primarySoft: '#e0e7ff',
  accent: '#06b6d4',
  success: '#059669',
  warning: '#f59e0b',
  danger: '#dc2626',
  info: '#0ea5e9',
} as const;

export const statusColors: Record<ItemStatus, { background: string; text: string }> = {
  TODO: { background: '#64748b', text: '#ffffff' },
  IN_PROGRESS: { background: '#2563eb', text: '#ffffff' },
  IN_REVIEW: { background: '#7c3aed', text: '#ffffff' },
  BLOCKED: { background: '#dc2626', text: '#ffffff' },
  DONE: { background: '#059669', text: '#ffffff' },
};

export const statusLabels: Record<ItemStatus, string> = {
  TODO: 'To do',
  IN_PROGRESS: 'In progress',
  IN_REVIEW: 'In review',
  BLOCKED: 'Blocked',
  DONE: 'Done',
};

export const priorityColors: Record<ItemPriority, { background: string; text: string }> = {
  LOW: { background: '#64748b', text: '#ffffff' },
  MEDIUM: { background: '#0ea5e9', text: '#0f172a' },
  HIGH: { background: '#f59e0b', text: '#0f172a' },
  URGENT: { background: '#dc2626', text: '#ffffff' },
};

export const priorityLabels: Record<ItemPriority, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  URGENT: 'Urgent',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  pill: 999,
} as const;

export const typography = {
  title: { fontSize: 26, lineHeight: 32, fontWeight: '700' },
  heading: { fontSize: 19, lineHeight: 24, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 21 },
  bodyStrong: { fontSize: 15, lineHeight: 21, fontWeight: '600' },
  label: { fontSize: 12, lineHeight: 16, fontWeight: '600', letterSpacing: 0.3 },
  caption: { fontSize: 12, lineHeight: 16 },
} as const;
