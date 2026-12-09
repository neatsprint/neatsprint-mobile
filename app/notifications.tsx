import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter, type Href } from 'expo-router';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { EmptyState, ErrorState, LoadingState, Screen } from '@/components/screen';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from '@/hooks/use-notifications';
import { hrefForNotificationLink } from '@/lib/links';
import { colors, radius, spacing, typography } from '@/theme/tokens';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function when(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const now = new Date();
  const minutes = Math.round((now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) {
    return 'Just now';
  }
  if (minutes < 60) {
    return `${minutes}m ago`;
  }
  if (date.toDateString() === now.toDateString()) {
    return `${Math.round(minutes / 60)}h ago`;
  }
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

export default function NotificationsScreen() {
  const router = useRouter();
  const query = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();

  const items = query.data ?? [];
  const unread = items.filter((item) => item.read_at === null).length;

  const open = (id: string, link: string | null) => {
    markRead.mutate(id);
    const href = hrefForNotificationLink(link);
    if (href) {
      router.push(href as Href);
    }
  };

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
      <Stack.Screen options={{ title: 'Notifications' }} />

      <View style={styles.header}>
        <View style={styles.heading}>
          <Text style={styles.eyebrow}>{unread === 0 ? 'All caught up' : 'Unread'}</Text>
          <Text style={styles.title}>Notifications</Text>
        </View>
        {unread > 0 ? (
          <Pressable
            accessibilityRole="button"
            disabled={markAll.isPending}
            onPress={() => markAll.mutate()}
          >
            <Text style={styles.markAll}>Mark all read</Text>
          </Pressable>
        ) : null}
      </View>

      {query.isPending ? (
        <LoadingState label="Loading notifications…" />
      ) : query.isError ? (
        <ErrorState
          detail={query.error instanceof Error ? query.error.message : undefined}
          onRetry={() => void query.refetch()}
          title="Notifications did not load"
        />
      ) : items.length === 0 ? (
        <EmptyState
          detail="Assignments, mentions and sprint reminders will appear here."
          title="No notifications yet"
        />
      ) : (
        <View style={styles.list}>
          {items.map((item) => {
            const unreadItem = item.read_at === null;
            const opens = hrefForNotificationLink(item.link) !== null;
            return (
              <Pressable
                accessibilityRole="button"
                key={item.id}
                onPress={() => open(item.id, item.link)}
                style={({ pressed }) => [
                  styles.row,
                  unreadItem && styles.rowUnread,
                  pressed && styles.rowPressed,
                ]}
              >
                <View style={styles.rowBody}>
                  <View style={styles.rowTop}>
                    {unreadItem ? <View style={styles.dot} /> : null}
                    <Text numberOfLines={1} style={styles.rowTitle}>
                      {item.title}
                    </Text>
                    <Text style={styles.time}>{when(item.created_at)}</Text>
                  </View>
                  {item.body ? (
                    <Text numberOfLines={2} style={styles.body}>
                      {item.body}
                    </Text>
                  ) : null}
                </View>
                {opens ? (
                  <Ionicons color={colors.textTertiary} name="chevron-forward" size={16} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      )}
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
  markAll: {
    ...typography.bodyStrong,
    color: colors.primary,
    marginTop: spacing.sm,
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
  rowUnread: {
    borderColor: colors.primarySoft,
    borderLeftColor: colors.primary,
    borderLeftWidth: 3,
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
  dot: {
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    height: 7,
    width: 7,
  },
  rowTitle: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
    flex: 1,
  },
  time: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  body: {
    ...typography.body,
    color: colors.textSecondary,
    fontSize: 13,
  },
});
