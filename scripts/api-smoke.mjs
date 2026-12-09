#!/usr/bin/env node
/**
 * Live contract check for the endpoints the mobile client uses in P2-T08.
 *
 *   node scripts/api-smoke.mjs
 *
 * Defaults to the local gateway and the seeded owner account. Override with
 * NEATSPRINT_API_URL / NEATSPRINT_EMAIL / NEATSPRINT_PASSWORD. This is a developer check,
 * not CI: it needs the docker compose stack running.
 */
const API = (process.env.NEATSPRINT_API_URL ?? 'http://localhost:8000/api/v1').replace(/\/+$/, '');
const EMAIL = process.env.NEATSPRINT_EMAIL ?? 'owner@acme-labs.com';
const PASSWORD = process.env.NEATSPRINT_PASSWORD ?? 'NeatSprint!2026';

const failures = [];

function check(label, condition, detail = '') {
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${label}${condition ? '' : `  :: ${String(detail)}`}`);
  if (!condition) {
    failures.push(label);
  }
}

async function call(method, path, { token, body } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : undefined };
}

async function main() {
  console.log(`API ${API}\n`);

  const login = await call('POST', '/auth/login', { body: { email: EMAIL, password: PASSWORD } });
  check('sign-in returns 200', login.status === 200, login.status);
  const tokens = login.body?.data ?? {};
  check('sign-in returns both tokens', Boolean(tokens.access_token && tokens.refresh_token));
  check('sign-in returns the session user', Boolean(tokens.user?.id && tokens.user?.tenant_id));
  if (!tokens.access_token) {
    process.exit(1);
  }

  const profile = await call('GET', '/auth/me', { token: tokens.access_token });
  check('profile loads with the bearer token', profile.status === 200, profile.status);
  check('profile carries permissions', Array.isArray(profile.body?.data?.permissions));

  const myDay = await call('GET', '/tasks/my-day', { token: tokens.access_token });
  check('my day loads', myDay.status === 200, myDay.status);
  const data = myDay.body?.data ?? {};
  check('my day has projects', Array.isArray(data.projects));
  check('my day has assigned items', Array.isArray(data.assigned_items));
  check('my day reports completed_today', typeof data.completed_today === 'number');

  const item = data.assigned_items?.[0];
  if (item) {
    check(
      'assigned item has the fields the list renders',
      Boolean(item.id && item.key && item.title && item.status && item.priority),
      item,
    );
    const detail = await call('GET', `/tasks/backlog/${item.id}`, { token: tokens.access_token });
    check('item detail loads', detail.status === 200, detail.status);
    check('item detail matches the list row', detail.body?.data?.key === item.key);
  } else {
    console.log('SKIP  no assigned items on this account, detail check not run');
  }

  const refreshed = await call('POST', '/auth/refresh', {
    body: { refresh_token: tokens.refresh_token },
  });
  check('refresh rotates the token pair', refreshed.status === 200, refreshed.status);
  const next = refreshed.body?.data ?? {};
  check(
    'refresh returns a different refresh token',
    Boolean(next.refresh_token && next.refresh_token !== tokens.refresh_token),
  );

  if (next.access_token) {
    const afterRefresh = await call('GET', '/tasks/my-day', { token: next.access_token });
    check('the rotated access token works', afterRefresh.status === 200, afterRefresh.status);

    const logout = await call('POST', '/auth/logout', { token: next.access_token });
    check('sign-out returns 204', logout.status === 204, logout.status);
    // Access tokens are stateless JWTs with a 15-minute life; revocation shows up on refresh.
    const revoked = await call('POST', '/auth/refresh', {
      body: { refresh_token: next.refresh_token },
    });
    check('the revoked refresh token is rejected', revoked.status === 401, revoked.status);
  }

  console.log(`\n${failures.length === 0 ? 'PASS' : 'FAIL'}  (${failures.length} failed)`);
  process.exit(failures.length === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
