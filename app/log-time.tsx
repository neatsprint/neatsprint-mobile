import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Screen } from '@/components/screen';
import { useQueue } from '@/providers/queue';
import { colors, radius, spacing, typography } from '@/theme/tokens';

const PRESETS = [15, 30, 45, 60, 90, 120];

export default function LogTimeScreen() {
  const router = useRouter();
  const { enqueueTime } = useQueue();
  const { itemId, projectId, itemKey, itemTitle } = useLocalSearchParams<{
    itemId: string;
    projectId: string;
    itemKey: string;
    itemTitle: string;
  }>();
  const [minutes, setMinutes] = useState('30');
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    const parsed = Number(minutes.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 1440) {
      setError('Enter a duration between 1 and 1440 minutes.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const ended = new Date();
      const started = new Date(ended.getTime() - Math.round(parsed) * 60_000);
      await enqueueTime({
        itemId: itemId ?? null,
        projectId: projectId ?? null,
        startedAt: started.toISOString(),
        endedAt: ended.toISOString(),
        durationSeconds: Math.round(parsed) * 60,
        comment: comment.trim() ? comment.trim() : undefined,
      });
      router.back();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The time could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.flex}
    >
      <Stack.Screen options={{ title: 'Log time' }} />
      <Screen>
        <Text style={styles.eyebrow}>{itemKey ?? 'Manual time'}</Text>
        <Text style={styles.title} numberOfLines={2}>
          {itemTitle ?? 'Log time'}
        </Text>
        <Text style={styles.subtitle}>
          The entry ends now and is saved on this device first, then synced.
        </Text>

        <Text style={styles.label}>Duration</Text>
        <View style={styles.presets}>
          {PRESETS.map((preset) => {
            const active = minutes === String(preset);
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                key={preset}
                onPress={() => {
                  setMinutes(String(preset));
                  setError(null);
                }}
                style={[styles.preset, active && styles.presetActive]}
              >
                <Text style={[styles.presetText, active && styles.presetTextActive]}>
                  {preset < 60 ? `${preset}m` : `${preset / 60}h`}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.minutesRow}>
          <TextInput
            accessibilityLabel="Minutes"
            inputMode="numeric"
            keyboardType="number-pad"
            maxLength={4}
            onChangeText={(value) => {
              setMinutes(value.replace(/[^0-9]/g, ''));
              setError(null);
            }}
            placeholder="Minutes"
            placeholderTextColor={colors.textTertiary}
            style={[styles.input, styles.minutesInput]}
            value={minutes}
          />
          <Text style={styles.minutesLabel}>minutes</Text>
        </View>

        <Text style={styles.label}>Comment (optional)</Text>
        <TextInput
          accessibilityLabel="Comment"
          maxLength={500}
          multiline
          onChangeText={setComment}
          placeholder="What did you work on?"
          placeholderTextColor={colors.textTertiary}
          style={[styles.input, styles.comment]}
          textAlignVertical="top"
          value={comment}
        />
        <Text style={styles.counter}>{comment.length}/500</Text>

        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}

        <Pressable
          accessibilityRole="button"
          disabled={saving}
          onPress={() => void submit()}
          style={({ pressed }) => [styles.button, (pressed || saving) && styles.buttonPressed]}
        >
          <Text style={styles.buttonText}>{saving ? 'Saving…' : 'Save time'}</Text>
        </Pressable>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  eyebrow: {
    ...typography.label,
    color: colors.textTertiary,
    textTransform: 'uppercase',
  },
  title: {
    ...typography.heading,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
    marginBottom: spacing.xl,
    marginTop: spacing.xs,
  },
  label: {
    ...typography.label,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
    marginTop: spacing.md,
  },
  presets: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  preset: {
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  presetActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  presetText: {
    ...typography.bodyStrong,
    color: colors.textSecondary,
    fontSize: 13,
  },
  presetTextActive: {
    color: colors.textInverse,
  },
  minutesRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  minutesInput: {
    maxWidth: 110,
    textAlign: 'center',
  },
  minutesLabel: {
    ...typography.body,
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
  comment: {
    minHeight: 110,
  },
  counter: {
    ...typography.caption,
    color: colors.textTertiary,
    marginTop: spacing.xs,
    textAlign: 'right',
  },
  error: {
    ...typography.body,
    color: colors.danger,
    marginTop: spacing.md,
  },
  button: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    justifyContent: 'center',
    marginTop: spacing.xl,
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
});
