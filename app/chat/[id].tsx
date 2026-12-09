import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ErrorState, LoadingState } from '@/components/screen';
import {
  useChannelLive,
  useChannelMessages,
  useChatChannels,
  useMarkRead,
  useSendChatMessage,
  useTenantNames,
} from '@/hooks/use-chat';
import { initials } from '@/lib/chat';
import type { ChatMessage } from '@/lib/types';
import { colors, radius, spacing, typography } from '@/theme/tokens';

import { useAuth } from '@/providers/auth';
import { useChat } from '@/providers/chat';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function clock(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  const now = new Date();
  return date.toDateString() === now.toDateString()
    ? time
    : `${date.getDate()} ${MONTHS[date.getMonth()]} ${time}`;
}

export default function ChatThreadScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const channelId = Array.isArray(params.id) ? params.id[0] : params.id;

  const { user } = useAuth();
  const { status } = useChat();
  const channels = useChatChannels();
  const channel = channels.data?.find((item) => item.id === channelId);
  const thread = useChannelMessages(channelId);
  const names = useTenantNames();
  const send = useSendChatMessage(channelId);

  useChannelLive(channelId);
  const newest = thread.messages[thread.messages.length - 1]?.id;
  useMarkRead(channelId, newest);

  const [draft, setDraft] = useState('');
  const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const lastTyping = useRef(0);
  const { sendTyping } = useChat();

  const canSend = user?.permissions.includes('chat:message:send') ?? false;
  const count = thread.messages.length;

  useEffect(() => {
    if (count === 0) {
      return;
    }
    const handle = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 60);
    return () => clearTimeout(handle);
  }, [count]);

  const onDraftChange = (value: string) => {
    setDraft(value);
    if (!channelId || value.trim().length === 0) {
      return;
    }
    const now = Date.now();
    if (now - lastTyping.current > 3_000) {
      lastTyping.current = now;
      sendTyping(channelId);
    }
  };

  const submit = () => {
    const body = draft.trim();
    if (!body || send.isPending) {
      return;
    }
    send.mutate(body, {
      onSuccess: () => setDraft(''),
    });
  };

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.safe}>
      <Stack.Screen options={{ title: channel?.name ?? 'Chat' }} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
        style={styles.flex}
      >
        <View style={styles.connection}>
          <View style={[styles.dot, status === 'online' ? styles.dotOn : styles.dotOff]} />
          <Text style={styles.connectionText}>
            {status === 'online' ? 'Live' : 'Offline — messages will catch up when you reconnect'}
          </Text>
        </View>

        {thread.isPending ? (
          <LoadingState label="Loading messages…" />
        ) : thread.isError ? (
          <ErrorState
            detail={thread.error instanceof Error ? thread.error.message : undefined}
            onRetry={() => void thread.refetch()}
            title="This conversation did not load"
          />
        ) : (
          <ScrollView
            contentContainerStyle={styles.messages}
            keyboardShouldPersistTaps="handled"
            ref={scrollRef}
          >
            {thread.hasNextPage ? (
              <Pressable
                accessibilityRole="button"
                disabled={thread.isFetchingNextPage}
                onPress={() => void thread.fetchNextPage()}
                style={styles.earlier}
              >
                <Text style={styles.earlierText}>
                  {thread.isFetchingNextPage ? 'Loading…' : 'Load earlier messages'}
                </Text>
              </Pressable>
            ) : null}

            {count === 0 ? (
              <View style={styles.empty}>
                <Text style={styles.emptyTitle}>No messages yet</Text>
                <Text style={styles.emptyText}>
                  Say hello — everyone in this channel sees it live.
                </Text>
              </View>
            ) : (
              thread.messages.map((message) => (
                <Bubble
                  key={message.id}
                  message={message}
                  mine={message.author_id === user?.id}
                  name={
                    message.author_id === user?.id
                      ? 'You'
                      : (names.get(message.author_id ?? '')?.full_name ?? 'Teammate')
                  }
                />
              ))
            )}
          </ScrollView>
        )}

        {canSend ? (
          <View style={styles.composer}>
            <TextInput
              accessibilityLabel="Message"
              multiline
              onChangeText={onDraftChange}
              placeholder={`Message ${channel?.name ?? 'channel'}`}
              placeholderTextColor={colors.textTertiary}
              style={styles.input}
              value={draft}
            />
            <Pressable
              accessibilityRole="button"
              disabled={draft.trim().length === 0 || send.isPending}
              onPress={submit}
              style={[
                styles.send,
                (draft.trim().length === 0 || send.isPending) && styles.sendDisabled,
              ]}
            >
              {send.isPending ? (
                <ActivityIndicator color={colors.textInverse} size="small" />
              ) : (
                <Ionicons color={colors.textInverse} name="send" size={18} />
              )}
            </Pressable>
          </View>
        ) : (
          <Text style={styles.readOnly}>
            Your role can read this channel but not post.
          </Text>
        )}

        {send.isError ? (
          <Text style={styles.error}>
            {send.error instanceof Error ? send.error.message : 'The message was not sent.'}
          </Text>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Bubble({
  message,
  mine,
  name,
}: {
  message: ChatMessage;
  mine: boolean;
  name: string;
}) {
  if (message.system) {
    return (
      <View style={styles.system}>
        <Text style={styles.systemText}>
          {message.body ?? 'Daily scrum'}
        </Text>
        <Text style={styles.systemTime}>{clock(message.created_at)}</Text>
      </View>
    );
  }

  return (
    <View style={[styles.bubbleRow, mine ? styles.bubbleRowMine : styles.bubbleRowOther]}>
      {!mine ? (
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials(name)}</Text>
        </View>
      ) : null}
      <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleOther]}>
        <View style={styles.bubbleMeta}>
          <Text style={styles.author}>{name}</Text>
          <Text style={styles.time}>
            {clock(message.created_at)}
            {message.edited_at ? ' · edited' : ''}
          </Text>
        </View>
        <Text style={[styles.body, message.deleted && styles.deletedBody]}>
          {message.deleted ? 'Message deleted' : (message.body ?? '')}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    backgroundColor: colors.canvas,
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  connection: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
  },
  dot: {
    borderRadius: radius.pill,
    height: 7,
    width: 7,
  },
  dotOn: {
    backgroundColor: colors.success,
  },
  dotOff: {
    backgroundColor: colors.warning,
  },
  connectionText: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  messages: {
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  earlier: {
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  earlierText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
  empty: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
  },
  emptyTitle: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
  },
  emptyText: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  bubbleRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  bubbleRowMine: {
    justifyContent: 'flex-end',
  },
  bubbleRowOther: {
    justifyContent: 'flex-start',
  },
  avatar: {
    alignItems: 'center',
    backgroundColor: colors.subtle,
    borderRadius: radius.pill,
    height: 30,
    justifyContent: 'center',
    marginTop: 18,
    width: 30,
  },
  avatarText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '700',
  },
  bubble: {
    borderRadius: radius.lg,
    maxWidth: '82%',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  bubbleMine: {
    backgroundColor: colors.primarySoft,
  },
  bubbleOther: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: StyleSheet.hairlineWidth,
  },
  bubbleMeta: {
    alignItems: 'baseline',
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'space-between',
  },
  author: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '700',
  },
  time: {
    ...typography.caption,
    color: colors.textTertiary,
    fontSize: 10,
  },
  body: {
    ...typography.body,
    color: colors.textPrimary,
    marginTop: 2,
  },
  deletedBody: {
    color: colors.textTertiary,
    fontStyle: 'italic',
  },
  system: {
    alignItems: 'center',
    marginBottom: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  systemText: {
    ...typography.body,
    color: colors.textSecondary,
    fontStyle: 'italic',
    textAlign: 'center',
  },
  systemTime: {
    ...typography.caption,
    color: colors.textTertiary,
    fontSize: 10,
    marginTop: 2,
  },
  composer: {
    alignItems: 'flex-end',
    backgroundColor: colors.surface,
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  input: {
    ...typography.body,
    backgroundColor: colors.canvas,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    color: colors.textPrimary,
    flex: 1,
    maxHeight: 120,
    minHeight: 40,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  send: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  sendDisabled: {
    opacity: 0.5,
  },
  readOnly: {
    ...typography.caption,
    color: colors.textTertiary,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    textAlign: 'center',
  },
  error: {
    ...typography.caption,
    color: colors.danger,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
});
