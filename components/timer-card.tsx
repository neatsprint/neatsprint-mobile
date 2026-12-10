import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useReducer } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useItem } from '@/hooks/use-item';
import { currentTimerKey, useCurrentTimer, useStopTimer } from '@/hooks/use-timer';
import {
  elapsedLabel,
  initialStopTracker,
  reduceStop,
  STOP_DONE_MS,
  stopButtonBusy,
  stopMessageText,
  timerOrigin,
} from '@/lib/timer';
import { colors, radius, spacing, typography } from '@/theme/tokens';

const POLL_INTERVAL_MS = 2_000;

/**
 * "Timer running" card with **Stop timer** (`P2-T11`).
 *
 * The stop flow is a small state machine (`lib/timer.ts`) keyed to the session id, so the
 * "Ask again" state can never leak onto the next timer. The agent polls commands every 20 s, so
 * the card keeps watching for up to 45 s and only then reports no answer.
 */
export function TimerCard() {
  const timer = useCurrentTimer();
  const stop = useStopTimer();
  const queryClient = useQueryClient();
  const [state, dispatch] = useReducer(reduceStop, initialStopTracker);

  const session = timer.data ?? null;
  const sessionId = session?.id ?? null;
  const item = useItem(session?.item_id ?? undefined);

  // A different timer (or none) resets a stale stop state instead of carrying it over.
  useEffect(() => {
    dispatch({ type: 'session', sessionId });
  }, [sessionId]);

  const watching = state.phase === 'waiting' || state.phase === 'slow';
  useEffect(() => {
    if (!watching) {
      return;
    }
    const handle = setInterval(() => {
      void queryClient.invalidateQueries({ queryKey: currentTimerKey });
      dispatch({ type: 'tick', now: Date.now() });
    }, POLL_INTERVAL_MS);
    return () => clearInterval(handle);
  }, [watching, queryClient]);

  useEffect(() => {
    if (state.phase !== 'stopped') {
      return;
    }
    const handle = setTimeout(() => dispatch({ type: 'clear' }), STOP_DONE_MS);
    return () => clearTimeout(handle);
  }, [state.phase]);

  if (state.phase === 'stopped') {
    return (
      <View style={styles.card}>
        <View style={styles.row}>
          <View style={[styles.dot, styles.dotDone]} />
          <Text style={styles.eyebrow}>Timer stopped</Text>
        </View>
        <Text style={styles.message}>{stopMessageText('stopped')}</Text>
      </View>
    );
  }

  if (!session) {
    return null;
  }

  const busy = stop.isPending || stopButtonBusy(state.phase);

  const request = () => {
    dispatch({ type: 'request', sessionId: session.id, now: Date.now() });
    stop.mutate(session, {
      onSuccess: (result) => {
        if (result === 'requested') {
          dispatch({ type: 'requested', now: Date.now() });
        } else {
          dispatch({ type: 'stopped-now', sessionId: session.id, now: Date.now() });
        }
      },
      onError: () => dispatch({ type: 'failed' }),
    });
  };

  const message = stopMessageText(state.phase);

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={[styles.dot, styles.dotLive]} />
        <Text style={styles.eyebrow}>{session ? 'Timer running' : 'Timer stopped'}</Text>
        <Text style={styles.elapsed}>{elapsedLabel(session.elapsed_seconds)}</Text>
      </View>

      <Text numberOfLines={1} style={styles.title}>
        {item.data ? `${item.data.key} · ${item.data.title}` : 'Tracking work'}
      </Text>
      <Text style={styles.detail}>{timerOrigin(session)}</Text>

      {message ? <Text style={styles.message}>{message}</Text> : null}
      {stop.isError ? (
        <Text style={styles.error}>
          {stop.error instanceof Error ? stop.error.message : 'The timer was not stopped.'}
        </Text>
      ) : null}

      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={request}
        style={[styles.button, busy && styles.disabled]}
      >
        {busy ? (
          <ActivityIndicator color={colors.textInverse} size="small" />
        ) : (
          <>
            <Ionicons color={colors.textInverse} name="stop-circle-outline" size={18} />
            <Text style={styles.buttonText}>
              {state.phase === 'failed' ? 'Ask again' : 'Stop timer'}
            </Text>
          </>
        )}
      </Pressable>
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
