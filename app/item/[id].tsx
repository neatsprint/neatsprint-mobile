import { Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { PriorityPill, StatusPill } from '@/components/pills';
import { ErrorState, LoadingState, Screen } from '@/components/screen';
import { useItem } from '@/hooks/use-item';
import { useMyDay } from '@/hooks/use-my-day';
import { formatDate, typeLabel } from '@/lib/format';
import { useAuth } from '@/providers/auth';
import { colors, radius, spacing, typography } from '@/theme/tokens';

export default function ItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const query = useItem(id);
  const myDay = useMyDay();
  const item = query.data;
  const project = myDay.data?.projects.find((candidate) => candidate.id === item?.project_id);
  const due = formatDate(item?.due_date ?? null);

  return (
    <>
      <Stack.Screen options={{ title: item?.key ?? 'Item' }} />
      <Screen>
        {query.isPending ? (
          <LoadingState label="Loading the item…" />
        ) : query.isError || !item ? (
          <ErrorState
            detail={
              query.error instanceof Error
                ? query.error.message
                : 'This item may have been deleted or moved.'
            }
            onRetry={() => void query.refetch()}
            title="Item unavailable"
          />
        ) : (
          <>
            <View style={styles.topRow}>
              <Text style={styles.key}>{item.key}</Text>
              <StatusPill status={item.status} />
            </View>
            <Text style={styles.title}>{item.title}</Text>

            <View style={styles.metaCard}>
              <MetaRow label="Project" value={project ? `${project.key} · ${project.name}` : '—'} />
              <MetaRow label="Type" value={typeLabel(item.type)} />
              <MetaRow label="Priority" value={<PriorityPill priority={item.priority} />} />
              <MetaRow
                label="Estimate"
                value={item.estimate_points !== null ? `${item.estimate_points} points` : 'Not estimated'}
              />
              <MetaRow label="Due" value={due ?? 'No due date'} />
              <MetaRow
                label="Assignee"
                value={item.assignee_id === user?.id ? 'You' : item.assignee_id ? 'Another member' : 'Unassigned'}
                last
              />
            </View>

            <Text style={styles.sectionTitle}>Description</Text>
            <View style={styles.descriptionCard}>
              <Text style={item.description ? styles.description : styles.muted}>
                {item.description?.trim() ? item.description : 'No description yet.'}
              </Text>
            </View>

            <Text style={styles.footnote}>
              Status updates, comments and time entry arrive with the next mobile update.
            </Text>
          </>
        )}
      </Screen>
    </>
  );
}

function MetaRow({
  label,
  value,
  last = false,
}: {
  label: string;
  value: React.ReactNode;
  last?: boolean;
}) {
  return (
    <View style={[styles.metaRow, !last && styles.metaRowBorder]}>
      <Text style={styles.metaLabel}>{label}</Text>
      {typeof value === 'string' ? <Text style={styles.metaValue}>{value}</Text> : value}
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  key: {
    ...typography.label,
    color: colors.textTertiary,
  },
  title: {
    ...typography.title,
    color: colors.textPrimary,
    marginBottom: spacing.lg,
  },
  metaCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  metaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  metaRowBorder: {
    borderBottomColor: colors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  metaLabel: {
    ...typography.body,
    color: colors.textSecondary,
  },
  metaValue: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
    flexShrink: 1,
    textAlign: 'right',
  },
  sectionTitle: {
    ...typography.heading,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  descriptionCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
  },
  description: {
    ...typography.body,
    color: colors.textPrimary,
  },
  muted: {
    ...typography.body,
    color: colors.textTertiary,
  },
  footnote: {
    ...typography.caption,
    color: colors.textTertiary,
    marginTop: spacing.xl,
    textAlign: 'center',
  },
});
