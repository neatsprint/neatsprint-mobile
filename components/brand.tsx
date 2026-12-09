import { StyleSheet, Text, View } from 'react-native';

import { colors, spacing, typography } from '@/theme/tokens';

export function BrandMark({ size = 44 }: { size?: number }) {
  return (
    <View
      accessible={false}
      style={[styles.mark, { width: size, height: size, borderRadius: size * 0.225 }]}
    >
      <Text style={[styles.markText, { fontSize: size * 0.42 }]}>NS</Text>
    </View>
  );
}

export function BrandLockup({ size = 44 }: { size?: number }) {
  return (
    <View style={styles.row}>
      <BrandMark size={size} />
      <View>
        <Text style={styles.wordmark}>NeatSprint</Text>
        <Text style={styles.tagline}>AI-POWERED ENTERPRISE AGILE</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    justifyContent: 'center',
  },
  markText: {
    color: colors.textInverse,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
  },
  wordmark: {
    color: colors.textPrimary,
    fontSize: typography.heading.fontSize,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  tagline: {
    color: colors.textTertiary,
    fontSize: 9,
    fontWeight: '600',
    letterSpacing: 1.1,
    marginTop: spacing.xs / 2,
  },
});
