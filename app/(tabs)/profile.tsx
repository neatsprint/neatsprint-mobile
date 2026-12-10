import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { BrandLockup } from '@/components/brand';
import { Chip } from '@/components/pills';
import { Screen } from '@/components/screen';
import { APP_VERSION, API_BASE_URL } from '@/lib/config';
import { useAuth } from '@/providers/auth';
import { useQueue } from '@/providers/queue';
import { colors, radius, spacing, typography } from '@/theme/tokens';

export default function ProfileScreen() {
  const { user, biometrics, busy, signOut, signOutEverywhere } = useAuth();
  const { pending, failed, busy: syncing, flushNow, discardFailed } = useQueue();

  function confirmDiscardFailed() {
    Alert.alert(
      'Discard failed changes?',
      'These changes were rejected by the server and will not be sent again.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: () => void discardFailed() },
      ],
    );
  }

  function confirmSignOutEverywhere() {
    Alert.alert(
      'Sign out everywhere?',
      'This revokes every active session for your account, including this phone and your desktop app.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign out everywhere',
          style: 'destructive',
          onPress: () => void signOutEverywhere(),
        },
      ],
    );
  }

  return (
    <Screen>
      <View style={styles.identity}>
        <BrandLockup />
        <View style={styles.identityText}>
          <Text style={styles.name}>{user?.full_name ?? 'Signed in'}</Text>
          <Text style={styles.email}>{user?.email ?? ''}</Text>
        </View>
        <View style={styles.roles}>
          {(user?.roles ?? []).map((role) => (
            <Chip key={role} label={role} />
          ))}
        </View>
      </View>

      <Text style={styles.sectionTitle}>Security</Text>
      <View style={styles.card}>
        <Row
          label="Biometric unlock"
          value={biometrics.available ? `On · ${biometrics.label}` : 'Not available on this device'}
        />
        <Row label="Token storage" value="Device secure store" />
        <Row label="Sign-in" value="Email and password + MFA" last />
      </View>

      <Text style={styles.sectionTitle}>Offline queue</Text>
      <View style={styles.card}>
        <Row label="Waiting to sync" value={String(pending)} />
        <Row label="Failed" value={String(failed)} last />
        <View style={styles.queueActions}>
          <Pressable
            accessibilityRole="button"
            disabled={syncing || pending + failed === 0}
            onPress={() => void flushNow(true)}
          >
            <Text style={[styles.queueAction, pending + failed === 0 && styles.queueActionMuted]}>
              {syncing ? 'Syncing…' : 'Sync now'}
            </Text>
          </Pressable>
          {failed > 0 ? (
            <Pressable accessibilityRole="button" onPress={confirmDiscardFailed}>
              <Text style={styles.discard}>Discard failed</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <Text style={styles.sectionTitle}>About</Text>
      <View style={styles.card}>
        <Row label="App version" value={APP_VERSION} />
        <Row label="API" value={API_BASE_URL} />
        <Row label="Workspace" value={user?.tenant_id.slice(0, 8) ?? '—'} last />
      </View>

      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => void signOut()}
        style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
        testID="sign-out"
      >
        <Text style={styles.secondaryText}>{busy ? 'Signing out…' : 'Sign out'}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={confirmSignOutEverywhere}
        style={({ pressed }) => [styles.dangerButton, pressed && styles.pressed]}
      >
        <Text style={styles.dangerText}>Sign out everywhere</Text>
      </Pressable>

      <Text style={styles.footnote}>
        NeatSprint never shows screenshots or monitoring captures on mobile.
      </Text>
    </Screen>
  );
}

function Row({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.row, !last && styles.rowBorder]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text numberOfLines={1} style={styles.rowValue}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  identity: {
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  identityText: {
    gap: 2,
  },
  name: {
    ...typography.title,
    color: colors.textPrimary,
  },
  email: {
    ...typography.body,
    color: colors.textSecondary,
  },
  roles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.label,
    color: colors.textTertiary,
    marginBottom: spacing.sm,
    marginTop: spacing.md,
    textTransform: 'uppercase',
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
    justifyContent: 'space-between',
    minHeight: 44,
  },
  rowBorder: {
    borderBottomColor: colors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowLabel: {
    ...typography.body,
    color: colors.textSecondary,
  },
  rowValue: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
    flexShrink: 1,
    textAlign: 'right',
  },
  queueActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.lg,
    minHeight: 44,
  },
  queueAction: {
    ...typography.bodyStrong,
    color: colors.primary,
  },
  queueActionMuted: {
    color: colors.textTertiary,
  },
  discard: {
    ...typography.bodyStrong,
    color: colors.danger,
  },
  secondaryButton: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    marginTop: spacing.xl,
    minHeight: 48,
  },
  secondaryText: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
  },
  dangerButton: {
    alignItems: 'center',
    borderRadius: radius.md,
    justifyContent: 'center',
    marginTop: spacing.sm,
    minHeight: 48,
  },
  dangerText: {
    ...typography.bodyStrong,
    color: colors.danger,
  },
  pressed: {
    opacity: 0.7,
  },
  footnote: {
    ...typography.caption,
    color: colors.textTertiary,
    marginTop: spacing.xl,
    textAlign: 'center',
  },
});
