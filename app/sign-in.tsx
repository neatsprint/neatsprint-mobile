import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useState } from 'react';

import { BrandLockup } from '@/components/brand';
import { Screen } from '@/components/screen';
import { useAuth } from '@/providers/auth';
import { colors, radius, spacing, typography } from '@/theme/tokens';

export default function SignInScreen() {
  const {
    signIn,
    submitMfa,
    cancelMfa,
    unlock,
    mfaPending,
    biometrics,
    hasStoredSession,
    busy,
    error,
    clearError,
  } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  async function onSubmit() {
    if (mfaPending) {
      if (code.trim().length < 6) {
        return;
      }
      await submitMfa(code);
      return;
    }
    if (!email.trim() || !password) {
      return;
    }
    await signIn(email, password);
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.flex}
    >
      <Screen>
        <View style={styles.brand}>
          <BrandLockup size={52} />
        </View>

        <Text style={styles.title}>{mfaPending ? 'Two-step verification' : 'Welcome back'}</Text>
        <Text style={styles.subtitle}>
          {mfaPending
            ? 'Enter the 6-digit code from your authenticator app.'
            : 'Sign in to see your assigned work and today’s plan.'}
        </Text>

        {mfaPending ? (
          <>
            <Field label="Verification code">
              <TextInput
                autoFocus
                autoComplete="one-time-code"
                keyboardType="number-pad"
                maxLength={8}
                onChangeText={(value) => {
                  clearError();
                  setCode(value);
                }}
                onSubmitEditing={() => void onSubmit()}
                placeholder="123456"
                placeholderTextColor={colors.textTertiary}
                style={styles.input}
                textContentType="oneTimeCode"
                value={code}
              />
            </Field>
            <PrimaryButton busy={busy} label="Verify" onPress={() => void onSubmit()} />
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setCode('');
                cancelMfa();
              }}
              style={styles.linkButton}
            >
              <Text style={styles.linkText}>Start over</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Field label="Work email">
              <TextInput
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                inputMode="email"
                keyboardType="email-address"
                onChangeText={(value) => {
                  clearError();
                  setEmail(value);
                }}
                placeholder="you@company.com"
                placeholderTextColor={colors.textTertiary}
                returnKeyType="next"
                style={styles.input}
                textContentType="username"
                value={email}
              />
            </Field>
            <Field label="Password">
              <View style={styles.passwordRow}>
                <TextInput
                  autoCapitalize="none"
                  autoComplete="current-password"
                  onChangeText={(value) => {
                    clearError();
                    setPassword(value);
                  }}
                  onSubmitEditing={() => void onSubmit()}
                  placeholder="Your password"
                  placeholderTextColor={colors.textTertiary}
                  returnKeyType="go"
                  secureTextEntry={!showPassword}
                  style={[styles.input, styles.flex]}
                  textContentType="password"
                  value={password}
                />
                <Pressable
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                  accessibilityRole="button"
                  onPress={() => setShowPassword((current) => !current)}
                  style={styles.showButton}
                >
                  <Text style={styles.showText}>{showPassword ? 'Hide' : 'Show'}</Text>
                </Pressable>
              </View>
            </Field>
            <PrimaryButton busy={busy} label="Sign in" onPress={() => void onSubmit()} />

            {hasStoredSession && biometrics.available ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => void unlock()}
                style={styles.linkButton}
              >
                <Text style={styles.linkText}>Unlock with {biometrics.label}</Text>
              </Pressable>
            ) : null}
          </>
        )}

        {error ? (
          <View accessibilityRole="alert" style={styles.error}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <Text style={styles.footnote}>
          No account? Ask your workspace admin to invite you.
        </Text>
      </Screen>
    </KeyboardAvoidingView>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

function PrimaryButton({
  label,
  busy,
  onPress,
}: {
  label: string;
  busy: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.button, (pressed || busy) && styles.buttonPressed]}
    >
      <Text style={styles.buttonText}>{busy ? 'Please wait…' : label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  brand: {
    marginBottom: spacing.xxl,
    marginTop: spacing.xl,
  },
  title: {
    ...typography.title,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
    marginBottom: spacing.xl,
    marginTop: spacing.xs,
  },
  field: {
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  label: {
    ...typography.label,
    color: colors.textSecondary,
  },
  input: {
    ...typography.body,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.textPrimary,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  passwordRow: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  showButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    position: 'absolute',
    right: 0,
  },
  showText: {
    ...typography.bodyStrong,
    color: colors.primary,
    fontSize: 13,
  },
  button: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    justifyContent: 'center',
    marginTop: spacing.sm,
    minHeight: 50,
  },
  buttonPressed: {
    backgroundColor: colors.primaryPressed,
    opacity: 0.9,
  },
  buttonText: {
    ...typography.bodyStrong,
    color: colors.textInverse,
    fontSize: 16,
  },
  linkButton: {
    alignItems: 'center',
    marginTop: spacing.lg,
    paddingVertical: spacing.sm,
  },
  linkText: {
    ...typography.bodyStrong,
    color: colors.primary,
  },
  error: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: spacing.lg,
    padding: spacing.md,
  },
  errorText: {
    ...typography.body,
    color: colors.danger,
  },
  footnote: {
    ...typography.caption,
    color: colors.textTertiary,
    marginTop: spacing.xxl,
    textAlign: 'center',
  },
});
