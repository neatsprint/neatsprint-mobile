import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useItem } from '@/hooks/use-item';
import { currentTimerKey, useCurrentTimer, useStopTimer } from '@/hooks/use-timer';
import { elapsedLabel, stopMessageText, timerOrigin, type StopMessage } from '@/lib/timer';
import { colors, radius, spacing, typography } from '@/theme/tokens';

const POLL_ATTEMPTS = 10;
const POLL_INTERVAL_MS = 2_000;

/**
 * "Timer running" card with **Stop timer** (`P2-T11`).
 *
 * When the timer belongs to the desktop we only ask the agent to stop and then poll
 * `/work/current`, because the agent writes the entry with its idle segments. After 20 seconds
 * without a stop we say the desktop is offline rather than pretending it stopped.
 */
export function TimerCard() {
  const timer = useCurrentTimer();
  const stop = useStopTimer();
  const queryClient = useQueryClient();
  const [pendingStop, setPendingStop] = useState(false);
  const [timedOut, setTimedOut] = useState(false);

  const session = timer.data ?? null;
  const item = useItem(session?.item_id ?? undefined);
  // Depend on the id, not the object: every refetch returns a new snapshot, and using the object
  // here would restart the poll (and reset the attempt count) on every tick.
  const sessionId = session?.id ?? null;

  useEffect(() => {
    if (!pendingStop || !sessionId || timedOut) {
      return;
    }
    let attempts = 0;
    const handle = setInterval(() => {
      attempts += 1;
      void queryClient.invalidateQueries({ queryKey: currentTimerKey });
      if (attempts >= POLL_ATTEMPTS) {
        clearInterval(handle);
        setTimedOut(true);
      }
    }, POLL_INTERVAL_MS);
    return () => clearInterval(handle);
  }, [pendingStop, sessionId, timedOut, queryClient]);

  if (!session && !pendingStop) {
    return null;
  }

  const message: StopMessage = stop.isPending
    ? 'sending'
    : pendingStop
      ? session
        ? timedOut
          ? 'offline'
          : 'waiting'
        : 'stopped'
      : 'idle';

  const request = () => {
    if (!session) {
      return;
    }
    setTimedOut(false);
    stop.mutate(session, {
      onSuccess: () => setPendingStop(true),
    });
  };

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={[styles.dot, session ? styles.dotLive : styles.dotDone]} />
        <Text style={styles.eyebrow}>{session ? 'Timer running' : 'Timer stopped'}</Text>
        {session ? (
          <Text style={styles.elapsed}>{elapsedLabel(session.elapsed_seconds)}</Text>
        ) : null}
      </View>

      {session ? (
        <>
          <Text numberOfLines={1} style={styles.title}>
            {item.data ? `${item.data.key} · ${item.data.title}` : 'Tracking work'}
          </Text>
          <Text style={styles.detail}>{timerOrigin(session)}</Text>
        </>
      ) : null}

      {message !== 'idle' ? <Text style={styles.message}>{stopMessageText(message)}</Text> : null}
      {stop.isError ? (
        <Text style={styles.error}>
          {stop.error instanceof Error ? stop.error.message : 'The timer was not stopped.'}
        </Text>
      ) : null}

      {session ? (
        <Pressable
          accessibilityRole="button"
          disabled={stop.isPending || (pendingStop && !timedOut)}
          onPress={request}
          style={[styles.button, (stop.isPending || (pendingStop && !timedOut)) && styles.disabled]}
        >
          {stop.isPending ? (
            <ActivityIndicator color={colors.textInverse} size="small" />
          ) : (
            <>
              <Ionicons color={colors.textInverse} name="stop-circle-outline" size={18} />
              <Text style={styles.buttonText}>
                {timedOut ? 'Ask again' : 'Stop timer'}
              </Text>
            </>
          )}
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: spacing.xs,
    marginBottom: spacing.lg,
    padding: spacing.lg,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  dot: {
    borderRadius: radius.pill,
    height: 8,
    width: 8,
  },
  dotLive: {
    backgroundColor: colors.success,
  },
  dotDone: {
    backgroundColor: colors.textTertiary,
  },
  eyebrow: {
    ...typography.label,
    color: colors.textSecondary,
    flex: 1,
    textTransform: 'uppercase',
  },
  elapsed: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
  },
  title: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  detail: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  message: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  error: {
    ...typography.caption,
    color: colors.danger,
    marginTop: spacing.xs,
  },
  button: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: colors.danger,
    borderRadius: radius.md,
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  disabled: {
    opacity: 0.6,
  },
  buttonText: {
    ...typography.bodyStrong,
    color: colors.textInverse,
  },
});
