import { StyleSheet, Text, View } from 'react-native';

import type { ItemPriority, ItemStatus } from '@/lib/types';
import {
  priorityColors,
  priorityLabels,
  radius,
  spacing,
  statusColors,
  statusLabels,
  typography,
  colors,
} from '@/theme/tokens';

export function StatusPill({ status }: { status: ItemStatus }) {
  const palette = statusColors[status];
  return (
    <View style={[styles.pill, { backgroundColor: palette.background }]}>
      <Text style={[styles.text, { color: palette.text }]}>{statusLabels[status]}</Text>
    </View>
  );
}

export function PriorityPill({ priority }: { priority: ItemPriority }) {
  const palette = priorityColors[priority];
  return (
    <View style={[styles.pill, { backgroundColor: palette.background }]}>
      <Text style={[styles.text, { color: palette.text }]}>{priorityLabels[priority]}</Text>
    </View>
  );
}

export function Chip({ label }: { label: string }) {
  return (
    <View style={styles.chip}>
      <Text style={styles.chipText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  text: {
    ...typography.label,
    fontSize: 11,
    letterSpacing: 0.2,
  },
  chip: {
    backgroundColor: colors.subtle,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  chipText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
});
