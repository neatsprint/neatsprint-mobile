import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/providers/auth';
import { useQueue } from '@/providers/queue';
import { colors, radius, spacing, typography } from '@/theme/tokens';

/**
 * One banner for offline writes: pending, syncing or failed. Rendered by `Screen` on every
 * signed-in screen so a queued change is never invisible.
 */
export function SyncBanner() {
  const { state } = useAuth();
  const { pending, failed, busy, flushNow } = useQueue();

  if (state !== 'signedIn') {
    return null;
  }

  if (failed > 0) {
    return (
      <View style={[styles.banner, styles.failed]}>
        <Text style={styles.text}>
          {failed === 1 ? '1 change could not be saved' : `${failed} changes could not be saved`}
        </Text>
        <Pressable accessibilityRole="button" onPress={() => void flushNow(true)}>
          <Text style={styles.action}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  if (pending === 0) {
    return null;
  }

  return (
    <View style={[styles.banner, styles.pending]}>
      <Text style={styles.text}>
        {busy
          ? `Syncing ${pending === 1 ? '1 change' : `${pending} changes`}…`
          : `Offline — ${pending === 1 ? '1 change' : `${pending} changes`} will sync`}
      </Text>
      {!busy ? (
        <Pressable accessibilityRole="button" onPress={() => void flushNow(true)}>
          <Text style={styles.action}>Sync now</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    alignItems: 'center',
    borderRadius: radius.md,
    flexDirection: 'row',
    gap: spacing.md,
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  pending: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
    borderWidth: StyleSheet.hairlineWidth,
  },
  failed: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
    borderWidth: StyleSheet.hairlineWidth,
  },
  text: {
    ...typography.caption,
    color: colors.textPrimary,
    flex: 1,
    fontWeight: '600',
  },
  action: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '700',
  },
});
