import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BrandLockup } from '@/components/brand';
import { Screen } from '@/components/screen';
import { useAuth } from '@/providers/auth';
import { colors, radius, spacing, typography } from '@/theme/tokens';

export default function UnlockScreen() {
  const { user, biometrics, unlock, usePasswordInstead, error } = useAuth();
  const [attempted, setAttempted] = useState(false);
  const prompted = useRef(false);

  useEffect(() => {
    if (prompted.current || !biometrics.available) {
      return;
    }
    prompted.current = true;
    void unlock().finally(() => setAttempted(true));
  }, [biometrics.available, unlock]);

  return (
    <Screen>
      <View style={styles.content}>
        <BrandLockup size={52} />
        <Text style={styles.title}>Welcome back{user ? `, ${user.full_name.split(' ')[0]}` : ''}</Text>
        <Text style={styles.subtitle}>
          {biometrics.available
            ? `Unlock with ${biometrics.label} to open your saved session.`
            : 'Biometric unlock is not available on this device. Sign in with your password to continue.'}
        </Text>

        {biometrics.available ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => void unlock().finally(() => setAttempted(true))}
            style={({ pressed }) => [styles.primary, pressed && styles.primaryPressed]}
          >
            <Text style={styles.primaryText}>Unlock with {biometrics.label}</Text>
          </Pressable>
        ) : null}

        <Pressable
          accessibilityRole="button"
          onPress={usePasswordInstead}
          style={styles.secondary}
        >
          <Text style={styles.secondaryText}>
            {biometrics.available ? 'Use password instead' : 'Sign in with password'}
          </Text>
        </Pressable>

        {attempted && biometrics.available ? (
          <Text style={styles.hint}>
            Biometrics were cancelled or did not match. Try again, or sign in with your password.
          </Text>
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    gap: spacing.md,
    justifyContent: 'center',
    paddingTop: spacing.xxl,
  },
  title: {
    ...typography.title,
    color: colors.textPrimary,
    marginTop: spacing.xl,
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
    marginBottom: spacing.lg,
  },
  primary: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    justifyContent: 'center',
    minHeight: 50,
  },
  primaryPressed: {
    backgroundColor: colors.primaryPressed,
  },
  primaryText: {
    ...typography.bodyStrong,
    color: colors.textInverse,
    fontSize: 16,
  },
  secondary: {
    alignItems: 'center',
    borderRadius: radius.md,
    justifyContent: 'center',
    minHeight: 48,
  },
  secondaryText: {
    ...typography.bodyStrong,
    color: colors.primary,
  },
  hint: {
    ...typography.caption,
    color: colors.textTertiary,
    textAlign: 'center',
  },
  error: {
    ...typography.caption,
    color: colors.danger,
    textAlign: 'center',
  },
});
