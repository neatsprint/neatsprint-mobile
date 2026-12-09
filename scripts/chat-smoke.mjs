#!/usr/bin/env node
/**
 * Live contract check for the mobile chat, ticket WebSocket, push registry and notifications
 * (`P2-T10`).
 *
 *   node scripts/chat-smoke.mjs
 *
 * Defaults to the local gateway and the seeded lead account (a team member, so it can post). Override with
 * NEATSPRINT_API_URL / NEATSPRINT_EMAIL / NEATSPRINT_PASSWORD. Needs the compose stack; it
 * creates a throwaway channel named `mobile-smoke-<timestamp>` and archives it at the end.
 */
const API = (process.env.NEATSPRINT_API_URL ?? 'http://localhost:8000/api/v1').replace(/\/+$/, '');
const EMAIL = process.env.NEATSPRINT_EMAIL ?? 'lead@acme-labs.com';
const PASSWORD = process.env.NEATSPRINT_PASSWORD ?? 'NeatSprint!2026';
const WS = API.replace(/^http(s?):\/\//, 'ws$1://');

const failures = [];

function check(label, condition, detail = '') {
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${label}${condition ? '' : `  :: ${String(detail)}`}`);
  if (!condition) {
    failures.push(label);
  }
}

async function call(method, path, { token, body, idempotencyKey } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }
  const response = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let parsed;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }
  return { status: response.status, body: parsed };
}

function openSocket(ticket) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`${WS}/chat/ws?ticket=${encodeURIComponent(ticket)}`);
    const events = [];
    const waiters = [];
    const timer = setTimeout(() => reject(new Error('socket did not open')), 10_000);

    socket.addEventListener('message', (event) => {
      let parsed;
      try {
        parsed = JSON.parse(event.data);
      } catch {
        return;
      }
      events.push(parsed);
      for (const waiter of [...waiters]) {
        if (waiter.accept(parsed)) {
          waiters.splice(waiters.indexOf(waiter), 1);
          clearTimeout(waiter.timer);
          waiter.resolve(parsed);
        }
      }
    });

    socket.addEventListener('open', () => {
      clearTimeout(timer);
      resolve({
        socket,
        events,
        waitFor(predicate, ms = 8_000) {
          const existing = events.find(predicate);
          if (existing) {
            return Promise.resolve(existing);
          }
          return new Promise((res, rej) => {
            const waiter = { accept: predicate, resolve: res };
            waiter.timer = setTimeout(() => {
              waiters.splice(waiters.indexOf(waiter), 1);
              rej(new Error('timed out waiting for a socket event'));
            }, ms);
            waiters.push(waiter);
          });
        },
      });
    });

    socket.addEventListener('error', () => {
      clearTimeout(timer);
      reject(new Error('socket error'));
    });
  });
}

async function main() {
  console.log(`API ${API}\n`);

  const login = await call('POST', '/auth/login', { body: { email: EMAIL, password: PASSWORD } });
  check('sign-in returns 200', login.status === 200, login.status);
  const token = login.body?.data?.access_token;
  if (!token) {
    process.exit(1);
  }

  const teams = await call('GET', '/teams', { token });
  check('teams load', teams.status === 200, teams.status);
  const userId = login.body?.data?.user?.id;
  // `/teams` lists every team the role may see; posting needs real membership, so probe each.
  let teamId = null;
  for (const team of teams.body?.data ?? []) {
    const members = await call('GET', `/teams/${team.id}/members`, { token });
    if ((members.body?.data ?? []).some((member) => member.user_id === userId)) {
      teamId = team.id;
      break;
    }
  }
  check('the signed-in user belongs to a team', Boolean(teamId));

  const channels = await call('GET', '/chat/channels', { token });
  check('channels load', channels.status === 200, channels.status);
  check('channel rows carry unread_count', (channels.body?.data ?? []).every?.((c) => typeof c.unread_count === 'number'));

  const name = `mobile-smoke-${Date.now()}`;
  // Posting requires team membership, so pick a channel the signed-in user can actually send to.
  let channelId = (channels.body?.data ?? []).find((channel) => channel.team_id === teamId)?.id ?? null;
  let created = false;
  if (teamId && !channelId) {
    const made = await call('POST', '/chat/channels', {
      token,
      body: { team_id: teamId, name, type: 'TEAM' },
    });
    check('a channel can be created when none exist', made.status === 201, made.status);
    channelId = made.body?.data?.id ?? null;
    created = true;
  }
  check('a channel is available to post in', Boolean(channelId));

  const ticket = await call('POST', '/chat/tickets', { token, body: { client: 'MOBILE' } });
  check('ticket is minted', ticket.status === 200 && Boolean(ticket.body?.data?.ticket), ticket.status);
  check('ticket advertises the ws path', ticket.body?.data?.ws_path === '/api/v1/chat/ws', ticket.body?.data?.ws_path);

  let connection;
  try {
    connection = await openSocket(ticket.body?.data?.ticket);
    const ready = await connection.waitFor((event) => event.type === 'ready');
    check('socket accepts the ticket and reports ready', ready.client === 'MOBILE', ready.client);
    check('ready carries presence users', Array.isArray(ready.users), ready.users);
  } catch (error) {
    check('socket accepts the ticket', false, error.message);
    console.log(`\nFAIL  (${failures.length} failed)`);
    process.exit(1);
  }

  if (channelId) {
    connection.socket.send(JSON.stringify({ type: 'subscribe', channel_id: channelId }));
    const subscribed = await connection.waitFor((event) => event.type === 'subscribed');
    check('subscribe is accepted', subscribed.channel_id === channelId, subscribed.channel_id);

    const clientId = crypto.randomUUID();
    const sent = await call('POST', `/chat/channels/${channelId}/messages`, {
      token,
      body: { body: `mobile smoke ${clientId}`, client_id: clientId, mentions: [] },
      idempotencyKey: clientId,
    });
    check('message is accepted', sent.status === 201, sent.status);
    const messageId = sent.body?.data?.id;

    const live = await connection.waitFor(
      (event) => event.type === 'message' && event.message?.id === messageId,
    );
    check('the message is fanned out to the socket', live.message?.body?.includes('mobile smoke'), live.message?.body);

    const duplicate = await call('POST', `/chat/channels/${channelId}/messages`, {
      token,
      body: { body: `mobile smoke ${clientId}`, client_id: clientId, mentions: [] },
      idempotencyKey: clientId,
    });
    check(
      'a repeated client_id is idempotent',
      (duplicate.status === 200 || duplicate.status === 201) && duplicate.body?.data?.id === messageId,
      `${duplicate.status} ${duplicate.body?.data?.id}`,
    );

    const read = await call('POST', `/chat/channels/${channelId}/read`, {
      token,
      body: { message_id: messageId },
    });
    check('mark read succeeds', read.status === 200, read.status);

    const deleted = await call('DELETE', `/chat/messages/${messageId}`, { token });
    check('own message can be deleted', deleted.status === 204, deleted.status);
    const removed = await connection.waitFor(
      (event) => event.type === 'message_deleted' && event.id === messageId,
    );
    check('the deletion is fanned out', removed.id === messageId);

    connection.socket.send(JSON.stringify({ type: 'typing', channel_id: channelId }));
    connection.socket.send(JSON.stringify({ type: 'ping' }));
    const pong = await connection.waitFor((event) => event.type === 'pong');
    check('ping is answered', pong.type === 'pong');

    if (created) {
      await call('DELETE', `/chat/channels/${channelId}`, { token });
    }
  }

  connection?.socket.close();

  const pushToken = `smoke${Date.now()}${Math.random().toString(16).slice(2)}`;
  const registered = await call('POST', '/iam/me/push-tokens', {
    token,
    body: {
      token: pushToken.padEnd(32, '0'),
      provider: 'FCM',
      platform: 'ANDROID',
      device_name: 'Smoke test',
    },
  });
  check('push token registers', registered.status === 200, registered.status);
  const pushId = registered.body?.data?.id;
  check('the registry never echoes the bearer token', registered.body?.data?.token === undefined);

  const listed = await call('GET', '/iam/me/push-tokens', { token });
  check(
    'push token is listed',
    listed.status === 200 && (listed.body?.data ?? []).some((row) => row.id === pushId),
    listed.status,
  );

  if (pushId) {
    const removedToken = await call('DELETE', `/iam/me/push-tokens/${pushId}`, { token });
    check('push token is removed', removedToken.status === 204, removedToken.status);
  }

  const notifications = await call('GET', '/iam/notifications?limit=5', { token });
  check('notifications load', notifications.status === 200, notifications.status);
  check('notification rows are an array', Array.isArray(notifications.body?.data));

  console.log(`\n${failures.length === 0 ? 'PASS' : 'FAIL'}  (${failures.length} failed)`);
  process.exit(failures.length === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
