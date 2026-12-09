import { useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { ItemCard } from '@/components/item-card';
import { EmptyState, ErrorState, LoadingState, Screen } from '@/components/screen';
import { useMyDay } from '@/hooks/use-my-day';
import { pluralise } from '@/lib/format';
import type { Item, Project } from '@/lib/types';
import { colors, radius, spacing, typography } from '@/theme/tokens';

type Filter = 'all' | 'open' | 'done';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'done', label: 'Done' },
];

function matches(item: Item, filter: Filter): boolean {
  if (filter === 'open') {
    return item.status !== 'DONE';
  }
  if (filter === 'done') {
    return item.status === 'DONE';
  }
  return true;
}

function groupByProject(
  items: Item[],
  projects: Project[],
): { project: Project | undefined; items: Item[] }[] {
  const groups: { project: Project | undefined; items: Item[] }[] = projects
    .map((project) => ({
      project,
      items: items.filter((item) => item.project_id === project.id),
    }))
    .filter((group) => group.items.length > 0);
  const known = new Set(projects.map((project) => project.id));
  const orphaned = items.filter((item) => !known.has(item.project_id));
  if (orphaned.length > 0) {
    groups.push({ project: undefined, items: orphaned });
  }
  return groups;
}

export default function MyWorkScreen() {
  const query = useMyDay();
  const [filter, setFilter] = useState<Filter>('all');
  const items = (query.data?.assigned_items ?? []).filter((item) => matches(item, filter));
  const groups = groupByProject(items, query.data?.projects ?? []);

  return (
    <Screen
      refreshControl={
        <RefreshControl
          colors={[colors.primary]}
          onRefresh={() => void query.refetch()}
          refreshing={query.isRefetching}
          tintColor={colors.primary}
        />
      }
    >
      <Text style={styles.eyebrow}>{pluralise(query.data?.assigned_items.length ?? 0, 'assigned item')}</Text>
      <Text style={styles.title}>My work</Text>

      <View style={styles.filters}>
        {FILTERS.map((option) => {
          const active = option.value === filter;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              key={option.value}
              onPress={() => setFilter(option.value)}
              style={[styles.filter, active && styles.filterActive]}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {query.isPending ? (
        <LoadingState label="Loading your work…" />
      ) : query.isError ? (
        <ErrorState
          detail={query.error instanceof Error ? query.error.message : undefined}
          onRetry={() => void query.refetch()}
          title="Your work did not load"
        />
      ) : groups.length === 0 ? (
        <EmptyState
          detail={
            filter === 'done'
              ? 'Items you complete will show here.'
              : 'Assigned items from every project you can see appear here.'
          }
          title={filter === 'done' ? 'Nothing completed yet' : 'No items in this view'}
        />
      ) : (
        groups.map((group) => (
          <View key={group.project?.id ?? 'other'} style={styles.group}>
            <View style={styles.groupHeader}>
              <Text style={styles.groupKey}>{group.project?.key ?? 'Other'}</Text>
              <Text style={styles.groupName} numberOfLines={1}>
                {group.project?.name ?? 'Other projects'}
              </Text>
              <Text style={styles.groupCount}>{group.items.length}</Text>
            </View>
            {group.items.map((item) => (
              <ItemCard item={item} key={item.id} />
            ))}
          </View>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  eyebrow: {
    ...typography.label,
    color: colors.textTertiary,
    textTransform: 'uppercase',
  },
  title: {
    ...typography.title,
    color: colors.textPrimary,
    marginBottom: spacing.lg,
  },
  filters: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.xl,
  },
  filter: {
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  filterActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterText: {
    ...typography.bodyStrong,
    color: colors.textSecondary,
    fontSize: 13,
  },
  filterTextActive: {
    color: colors.textInverse,
  },
  group: {
    marginBottom: spacing.lg,
  },
  groupHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  groupKey: {
    ...typography.label,
    color: colors.textTertiary,
  },
  groupName: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
    flex: 1,
  },
  groupCount: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});
