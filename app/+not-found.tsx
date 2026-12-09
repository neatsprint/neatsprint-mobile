import { Link } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/screen';
import { colors, spacing, typography } from '@/theme/tokens';

export default function NotFoundScreen() {
  return (
    <Screen>
      <View style={styles.content}>
        <Text style={styles.title}>This screen does not exist</Text>
        <Text style={styles.detail}>The link may be old, or the item was moved.</Text>
        <Link href="/(tabs)" style={styles.link}>
          Go to Home
        </Link>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.sm,
    paddingTop: spacing.xxl,
  },
  title: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  detail: {
    ...typography.body,
    color: colors.textSecondary,
  },
  link: {
    ...typography.bodyStrong,
    color: colors.primary,
    marginTop: spacing.md,
  },
});
