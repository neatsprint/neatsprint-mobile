import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from '@/providers/auth';
import { ChatProvider } from '@/providers/chat';
import { QueryProvider } from '@/providers/query';
import { QueueProvider } from '@/providers/queue';
import { usePushNotifications } from '@/hooks/use-push-notifications';
import { colors } from '@/theme/tokens';

function useAuthRedirect() {
  const { state } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (state === 'loading') {
      return;
    }
    const root = segments[0];
    const onSignIn = root === 'sign-in';
    const onUnlock = root === 'unlock';

    if (state === 'signedIn') {
      if (onSignIn || onUnlock) {
        router.replace('/(tabs)');
      }
      return;
    }
    if (state === 'locked') {
      if (!onUnlock) {
        router.replace('/unlock');
      }
      return;
    }
    if (!onSignIn) {
      router.replace('/sign-in');
    }
  }, [state, segments, router]);
}

function RootNavigator() {
  const { state } = useAuth();
  useAuthRedirect();
  usePushNotifications();

  if (state === 'loading') {
    return (
      <View style={styles.splash}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: colors.canvas },
        headerBackButtonDisplayMode: 'minimal',
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.canvas },
        headerTintColor: colors.textPrimary,
        headerTitleStyle: { fontWeight: '600' },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      <Stack.Screen name="unlock" options={{ headerShown: false }} />
      <Stack.Screen name="item/[id]" options={{ title: 'Item' }} />
      <Stack.Screen name="chat/[id]" options={{ title: 'Chat' }} />
      <Stack.Screen name="channel/[id]" options={{ title: 'Chat' }} />
      <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
      <Stack.Screen name="log-time" options={{ title: 'Log time', presentation: 'modal' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryProvider>
        <AuthProvider>
          <QueueProvider>
            <ChatProvider>
              <StatusBar style="dark" />
              <RootNavigator />
            </ChatProvider>
          </QueueProvider>
        </AuthProvider>
      </QueryProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: {
    alignItems: 'center',
    backgroundColor: colors.canvas,
    flex: 1,
    justifyContent: 'center',
  },
});
