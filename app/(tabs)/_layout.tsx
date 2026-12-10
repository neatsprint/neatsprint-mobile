import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { StyleSheet } from 'react-native';

import { colors, typography } from '@/theme/tokens';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textTertiary,
        tabBarLabelStyle: styles.label,
        tabBarStyle: styles.bar,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          // Stable hook for the Maestro flow: the label alone also matches Android's system
          // home button, which backgrounds the app (`P2-T21`).
          tabBarButtonTestID: 'tab-home',
          tabBarIcon: ({ color, size }) => <Ionicons color={color as string} name="home-outline" size={size} />,
        }}
      />
      <Tabs.Screen
        name="work"
        options={{
          title: 'My work',
          tabBarButtonTestID: 'tab-work',
          tabBarIcon: ({ color, size }) => (
            <Ionicons color={color as string} name="checkbox-outline" size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: 'Chat',
          tabBarButtonTestID: 'tab-chat',
          tabBarIcon: ({ color, size }) => (
            <Ionicons color={color as string} name="chatbubbles-outline" size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarButtonTestID: 'tab-profile',
          tabBarIcon: ({ color, size }) => (
            <Ionicons color={color as string} name="person-circle-outline" size={size} />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.surface,
    borderTopColor: colors.border,
  },
  label: {
    fontSize: typography.caption.fontSize,
    fontWeight: '600',
  },
});
