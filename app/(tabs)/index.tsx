import { RefreshControl, StyleSheet, Text, View } from 'react-native';

import { ItemCard } from '@/components/item-card';
import { EmptyState, ErrorState, LoadingState, Screen } from '@/components/screen';
import { useMyDay } from '@/hooks/use-my-day';
import { useToday } from '@/hooks/use-today';
import { formatDuration, greeting, pluralise, todayLabel } from '@/lib/format';
import { useAuth } from '@/providers/auth';
import { colors, radius, spacing, typography } from '@/theme/tokens';

export default function HomeScreen() {
  const { user } = useAuth();
  const query = useMyDay();
  const today = useToday();
  const myDay = query.data;
  const projectNames = new Map((myDay?.projects ?? []).map((project) => [project.id, project.name]));
  const openItems = (myDay?.assigned_items ?? []).filter((item) => item.status !== 'DONE');

  return (
    <Screen
      refreshControl={
        <RefreshControl
          colors={[colors.primary]}
          onRefresh={() => {
            void query.refetch();
            void today.refetch();
          }}
          refreshing={query.isRefetching || today.isRefetching}
          tintColor={colors.primary}
        />
      }
    >
      <View style={styles.header}>
        <Text style={styles.eyebrow}>{todayLabel()}</Text>
        <Text style={styles.title}>
          {greeting()}
          {user ? `, ${user.full_name.split(' ')[0]}` : ''}
        </Text>
        <Text style={styles.subtitle}>Here is what needs you today.</Text>
      </View>

      {query.isPending ? (
        <LoadingState label="Loading your day…" />
      ) : query.isError ? (
        <ErrorState
          detail={query.error instanceof Error ? query.error.message : undefined}
          onRetry={() => void query.refetch()}
          title="Your day did not load"
        />
      ) : (
        <>
          <View style={styles.statsRow}>
            <View style={styles.stat}>
              <Text style={styles.statValue}>{openItems.length}</Text>
              <Text style={styles.statLabel}>Open {pluralise(openItems.length, 'item')}</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statValue}>{myDay?.completed_today ?? 0}</Text>
              <Text style={styles.statLabel}>Completed today</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statValue}>
                {formatDuration(today.data?.total_seconds ?? 0)}
              </Text>
              <Text style={styles.statLabel}>Logged today</Text>
            </View>
          </View>

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Assigned to you</Text>
            <Text style={styles.sectionCount}>{myDay?.assigned_items.length ?? 0}</Text>
          </View>

          {myDay && myDay.assigned_items.length > 0 ? (
            myDay.assigned_items.map((item) => (
              <ItemCard item={item} key={item.id} projectName={projectNames.get(item.project_id)} />
            ))
          ) : (
            <EmptyState
              detail="When work is assigned to you it appears here and in your notifications."
              title="Nothing assigned right now"
            />
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.xs,
    marginBottom: spacing.xl,
  },
  eyebrow: {
    ...typography.label,
    color: colors.textTertiary,
    textTransform: 'uppercase',
  },
  title: {
    ...typography.title,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.xl,
  },
  stat: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    flex: 1,
    gap: spacing.xs,
    padding: spacing.md,
  },
  statValue: {
    color: colors.textPrimary,
    fontSize: 22,
    fontWeight: '700',
    lineHeight: 28,
  },
  statLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  sectionHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  sectionTitle: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  sectionCount: {
    ...typography.label,
    color: colors.textSecondary,
    backgroundColor: colors.subtle,
    borderRadius: radius.pill,
    overflow: 'hidden',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
});
