import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PriorityPill, StatusPill } from '@/components/pills';
import { formatDate, typeLabel } from '@/lib/format';
import type { Item } from '@/lib/types';
import { colors, radius, spacing, typography } from '@/theme/tokens';

export function ItemCard({ item, projectName }: { item: Item; projectName?: string }) {
  const router = useRouter();
  const due = formatDate(item.due_date);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.key}: ${item.title}`}
      onPress={() => router.push(`/item/${item.id}`)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.topRow}>
        <Text style={styles.key}>{item.key}</Text>
        <StatusPill status={item.status} />
      </View>
      <Text numberOfLines={2} style={styles.title}>
        {item.title}
      </Text>
      <View style={styles.metaRow}>
        <Text numberOfLines={1} style={styles.meta}>
          {projectName ? `${projectName} · ` : ''}
          {typeLabel(item.type)}
        </Text>
        {due ? <Text style={styles.meta}>Due {due}</Text> : null}
      </View>
      <View style={styles.pillRow}>
        <PriorityPill priority={item.priority} />
        {item.estimate_points !== null ? (
          <Text style={styles.meta}>{item.estimate_points} pts</Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
    marginBottom: spacing.md,
    padding: spacing.lg,
  },
  pressed: {
    backgroundColor: colors.subtle,
  },
  topRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  key: {
    ...typography.label,
    color: colors.textTertiary,
  },
  title: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
    fontSize: 16,
    lineHeight: 22,
  },
  metaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  meta: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  pillRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
  },
});
