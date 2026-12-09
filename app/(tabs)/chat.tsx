import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { EmptyState, ErrorState, LoadingState, Screen } from '@/components/screen';
import { useChatChannels } from '@/hooks/use-chat';
import { colors, radius, spacing, typography } from '@/theme/tokens';

import { useChat } from '@/providers/chat';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "14:05" today, "9 Dec" otherwise. */
function activityLabel(iso: string | null): string {
  if (!iso) {
    return '';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

function statusCopy(status: string): string {
  if (status === 'online') {
    return 'Live';
  }
  if (status === 'connecting') {
    return 'Connecting';
  }
  return 'Reconnecting';
}

export default function ChatScreen() {
  const router = useRouter();
  const query = useChatChannels();
  const { status } = useChat();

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
      <View style={styles.header}>
        <View style={styles.heading}>
          <Text style={styles.eyebrow}>Team chat</Text>
          <Text style={styles.title}>Chat</Text>
        </View>
        <View style={[styles.live, status === 'online' ? styles.liveOn : styles.liveOff]}>
          <View style={[styles.dot, status === 'online' ? styles.dotOn : styles.dotOff]} />
          <Text style={styles.liveText}>{statusCopy(status)}</Text>
        </View>
      </View>

      {query.isPending ? (
        <LoadingState label="Loading channels…" />
      ) : query.isError ? (
        <ErrorState
          detail={query.error instanceof Error ? query.error.message : undefined}
          onRetry={() => void query.refetch()}
          title="Channels did not load"
        />
      ) : (query.data?.length ?? 0) === 0 ? (
        <EmptyState
          detail="Channels are created by your team lead on the web app, then appear here."
          title="No channels yet"
        />
      ) : (
        <View style={styles.list}>
          {(query.data ?? []).map((channel) => (
            <Pressable
              accessibilityRole="button"
              key={channel.id}
              onPress={() => router.push(`/chat/${channel.id}` as Href)}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            >
              <View style={styles.rowBody}>
                <View style={styles.rowTop}>
                  <Text numberOfLines={1} style={styles.name}>
                    {channel.name}
                  </Text>
                  <Text style={styles.when}>
                    {activityLabel(channel.last_message_at)}
                  </Text>
                </View>
                <Text numberOfLines={1} style={styles.description}>
                  {channel.description ??
                    (channel.archived ? 'Archived channel' : 'No description')}
                </Text>
                {channel.standup_enabled ? (
                  <Text style={styles.meta}>Daily scrum on</Text>
                ) : null}
              </View>
              {channel.unread_count > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>
                    {channel.unread_count > 99 ? '99+' : channel.unread_count}
                  </Text>
                </View>
              ) : (
                <Ionicons color={colors.textTertiary} name="chevron-forward" size={16} />
              )}
            </Pressable>
          ))}
        </View>
      )}

      <Text style={styles.footnote}>
        Messages sync live while the app is open. Notifications arrive when the phone has a push
        token registered.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },
  heading: {
    flex: 1,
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
  live: {
    alignItems: 'center',
    borderRadius: radius.pill,
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  liveOn: {
    backgroundColor: '#d1fae5',
  },
  liveOff: {
    backgroundColor: colors.subtle,
  },
  dot: {
    borderRadius: radius.pill,
    height: 6,
    width: 6,
  },
  dotOn: {
    backgroundColor: colors.success,
  },
  dotOff: {
    backgroundColor: colors.textTertiary,
  },
  liveText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  list: {
    gap: spacing.sm,
  },
  row: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  rowPressed: {
    backgroundColor: colors.subtle,
  },
  rowBody: {
    flex: 1,
    gap: 2,
  },
  rowTop: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  name: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
    flex: 1,
  },
  when: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  description: {
    ...typography.body,
    color: colors.textSecondary,
    fontSize: 13,
  },
  meta: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  badge: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    minWidth: 22,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: {
    ...typography.caption,
    color: colors.textInverse,
    fontWeight: '700',
  },
  footnote: {
    ...typography.caption,
    color: colors.textTertiary,
    marginTop: spacing.xl,
  },
});
