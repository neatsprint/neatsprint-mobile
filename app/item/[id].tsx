import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PriorityPill, StatusPill } from '@/components/pills';
import { ErrorState, LoadingState, Screen } from '@/components/screen';
import { useItem } from '@/hooks/use-item';
import { useMyDay } from '@/hooks/use-my-day';
import { formatDate, typeLabel } from '@/lib/format';
import type { ItemStatus } from '@/lib/types';
import { allowedTransitions } from '@/lib/workflow';
import { useAuth } from '@/providers/auth';
import { useQueue } from '@/providers/queue';
import { colors, radius, spacing, statusLabels, typography } from '@/theme/tokens';

export default function ItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { enqueueTransition } = useQueue();
  const query = useItem(id);
  const myDay = useMyDay();
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [submitting, setSubmitting] = useState<ItemStatus | null>(null);
  const item = query.data;
  const project = myDay.data?.projects.find((candidate) => candidate.id === item?.project_id);
  const due = formatDate(item?.due_date ?? null);
  const canTransition = user?.permissions.includes('task:item:transition') ?? false;
  const canLogTime = user?.permissions.includes('work:log:write') ?? false;

  async function moveTo(status: ItemStatus) {
    if (!item || submitting) {
      return;
    }
    setSubmitting(status);
    setNotice(null);
    try {
      await enqueueTransition({ itemId: item.id, status });
      setNotice({ text: `Moving to ${statusLabels[status]}. It will sync automatically.`, error: false });
    } catch (error) {
      setNotice({
        text: error instanceof Error ? error.message : 'The change could not be saved.',
        error: true,
      });
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: item?.key ?? 'Item' }} />
      <Screen>
        {!item ? (
          query.isPending ? (
            <LoadingState label="Loading the item…" />
          ) : (
            <ErrorState
              detail={
                query.error instanceof Error
                  ? query.error.message
                  : 'This item may have been deleted or moved.'
              }
              onRetry={() => void query.refetch()}
              title="Item unavailable"
            />
          )
        ) : (
          <>
            {query.isError ? (
              <Text style={styles.offlineNote}>
                Offline — showing the saved copy. Changes you make are queued.
              </Text>
            ) : null}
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

            {canTransition ? (
              <View style={styles.actionCard}>
                <Text style={styles.actionTitle}>Move this item</Text>
                <View style={styles.actionRow}>
                  {allowedTransitions(item.status).map((status) => (
                    <Pressable
                      accessibilityRole="button"
                      disabled={submitting !== null}
                      key={status}
                      onPress={() => void moveTo(status)}
                      style={({ pressed }) => [
                        styles.actionChip,
                        (pressed || submitting === status) && styles.actionChipPressed,
                      ]}
                    >
                      <Text style={styles.actionChipText}>
                        {submitting === status ? 'Saving…' : statusLabels[status]}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                {notice ? (
                  <Text style={[styles.notice, notice.error && styles.noticeError]}>{notice.text}</Text>
                ) : (
                  <Text style={styles.actionHint}>
                    Changes are saved locally first and sync as soon as the server answers.
                  </Text>
                )}
              </View>
            ) : null}

            {canLogTime ? (
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  router.push({
                    pathname: '/log-time',
                    params: {
                      itemId: item.id,
                      projectId: item.project_id,
                      itemKey: item.key,
                      itemTitle: item.title,
                    },
                  })
                }
                style={({ pressed }) => [styles.logButton, pressed && styles.logButtonPressed]}
              >
                <Text style={styles.logButtonText}>Log time on this item</Text>
              </Pressable>
            ) : null}

            <Text style={styles.sectionTitle}>Description</Text>
            <View style={styles.descriptionCard}>
              <Text style={item.description ? styles.description : styles.muted}>
                {item.description?.trim() ? item.description : 'No description yet.'}
              </Text>
            </View>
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
  offlineNote: {
    ...typography.caption,
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    color: colors.textPrimary,
    marginBottom: spacing.md,
    padding: spacing.sm,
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
    marginBottom: spacing.lg,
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
  actionCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
    marginBottom: spacing.md,
    padding: spacing.lg,
  },
  actionTitle: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  actionChip: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  actionChipPressed: {
    opacity: 0.6,
  },
  actionChipText: {
    ...typography.bodyStrong,
    color: colors.primaryPressed,
    fontSize: 13,
  },
  actionHint: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  notice: {
    ...typography.caption,
    color: colors.success,
  },
  noticeError: {
    color: colors.danger,
  },
  logButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    justifyContent: 'center',
    marginBottom: spacing.xl,
    minHeight: 48,
  },
  logButtonPressed: {
    backgroundColor: colors.primaryPressed,
  },
  logButtonText: {
    ...typography.bodyStrong,
    color: colors.textInverse,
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
});
