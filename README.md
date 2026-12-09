# neatsprint-mobile

NeatSprint mobile app — on-the-go visibility, manual time and collaboration.

> **Status**: **P2-T08 and P2-T09 delivered** (2026-12-09). Sign-in with MFA, biometric unlock,
> `My day`, `My work`, read-only item detail, status changes and manual time run against the
> existing API. Writes are queued in the encrypted device store and flushed with retry/backoff when
> the server is reachable. Chat, push and deep-link routing arrive in `P2-T10`; remote timer stop in
> `P2-T11`. Screenshot review stays desktop-only.

## Stack

| Component | Choice |
| :--- | :--- |
| Framework | Expo SDK 58 (React Native 0.88) + TypeScript, Expo Router |
| Data | TanStack Query 5 |
| Secure storage | Expo SecureStore (iOS Keychain / Android Keystore) |
| Biometrics | `expo-local-authentication` (Face ID / Touch ID / fingerprint) |
| Push | Expo Notifications (wired in `P2-T10`) |
| Auth | Email/password + TOTP MFA, rotating refresh tokens |

Design tokens mirror `docs/UI_UX_DESIGN.md` §2.2 and the web app's `globals.css`.

## Quick start

```bash
npm install
npm start            # Expo dev server (press a / i, or scan with Expo Go)
```

The API base URL defaults to `http://localhost:8000/api/v1`, which works from a simulator. A
**physical phone needs your machine's LAN address** and the gateway must be reachable from it:

```bash
EXPO_PUBLIC_API_URL=http://192.168.1.20:8000/api/v1 npm start
```

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `EXPO_PUBLIC_API_URL` | `http://localhost:8000/api/v1` | Gateway base URL |
| `EXPO_PUBLIC_WEB_URL` | `http://localhost:3000` | Web app, used by links in `P2-T10` |

## Screens (P2-T08)

| Route | What it does |
| :--- | :--- |
| `/sign-in` | Email + password, TOTP challenge, inline problem details, password visibility |
| `/unlock` | OS biometric prompt before the saved refresh token is used; password fallback |
| `/(tabs)` Home | Greeting, open/completed counters, items assigned to you, notification bell, **Timer running** card with **Stop timer** |
| `/(tabs)/work` | Assigned items grouped by project with All / Open / Done filters |
| `/(tabs)/chat` | Channel rail with unread counts, last activity and a live/offline pill |
| `/chat/[id]` | Thread: history paging, composer, live edits/deletes, mark read |
| `/channel/[id]` | `neatsprint://channel/<id>` redirect into the thread |
| `/notifications` | In-app notifications, unread state, mark all read, tap-to-open |
| `/(tabs)/profile` | Identity, roles, biometric state, offline queue, API target, sign out |
| `/item/[id]` | Item detail, allowed status moves, log time, description |
| `/log-time` | Duration presets/custom minutes and a comment; saves offline first |

Status changes and manual time are the only writes. Both go through the offline queue: the app
saves the change on the device, then syncs it (with retry/backoff) and refreshes the affected
queries. The item screen keeps showing the last loaded copy when a refresh fails, so a change can
still be queued offline.
The launcher icon and splash still use the Expo template assets; the branded store assets are
generated from the masters with `scripts/brand_assets.py` in `P2-T13`/`P2-T20`.

## Security behaviour

Gates from `docs/SECURITY_REVIEW_P2.md` in the platform repository, §3:

- **Tokens** live in SecureStore with `WHEN_UNLOCKED_THIS_DEVICE_ONLY`; AsyncStorage and files are
  never used. `lib/session.test.ts` pins the key set.
- **Biometric gate**: on launch a saved session is `locked` until `expo-local-authentication`
  succeeds. Cancelling never falls back to a PIN; it falls back to the password form
  (`disableDeviceFallback: true`).
- **Refresh rotation**: `POST /auth/refresh` returns a new pair; only the newest is persisted.
  Concurrent `401`s share one refresh request, so a rotated token is never replayed.
- **Logout** revokes the session, then wipes every SecureStore key and the query cache. Failed
  network calls never leave tokens on the device. `Sign out everywhere` calls `/auth/logout-all`.
- **Logging** is allow-listed (`lib/logging.ts`): tokens, passwords, emails, titles and message
  bodies are dropped before anything reaches the console or a crash reporter.
- **Offline queue** (`lib/queue-core.ts`, ADR-037): status changes and manual time are stored in
  SecureStore — one encrypted key per entry plus a chunked index, minimum fields, capped at 100
  entries. The queue is purged on sign-out, sign-out-everywhere and session expiry, and it is never
  written to AsyncStorage or a file. Time entries carry a client UUIDv7 and the batch sends an
  `Idempotency-Key`, so a lost response cannot double-log time. A 4xx marks the entry failed and
  leaves it for the user; network/5xx/429 retry with 30 s → 1 h backoff.
- **Device binding** is deferred: mobile stays refresh-token-only in Phase 2 (ADR-035) with the
  rotation, revoke-all and biometric controls above. The desktop agent keeps its Ed25519 key.
- **Deep links** use the registered `neatsprint://` scheme; every id is re-authorised by the API
  before a screen renders it (ADR-036). `lib/links.ts` accepts `item`, `channel`, `notifications`
  and web backlog links carrying `?item=<uuid>`, requires a UUID, and fails closed to the not-found
  screen otherwise (`tests/links.test.ts` covers traversal, foreign hosts and `javascript:` inputs).
- **Push** registers the OS device token (FCM/APNs) after sign-in and deletes the registry row on
  sign-out; the token lives in SecureStore and is never logged. Notification data carries `link`,
  so a tap routes through the same validated deep-link path. Expo Go cannot receive remote pushes
  (Expo removed that support in SDK 53+), so delivery is verified on a dev build in `P2-T13`.

## API contract used

| Action | Endpoint |
| :--- | :--- |
| Sign in / MFA / refresh / logout | `POST /auth/login`, `/auth/login/mfa`, `/auth/refresh`, `/auth/logout`, `/auth/logout-all` |
| Profile | `GET /auth/me` |
| Home and lists | `GET /tasks/my-day` |
| Item detail | `GET /tasks/backlog/{id}` |
| Status change | `POST /tasks/backlog/{id}/transition` |
| Manual time (queued) | `POST /work/sync` with `Idempotency-Key` |
| Today's total | `GET /work/today` |
| Running timer | `GET /work/current` (polls every 30 s) |
| Remote stop | `POST /work/timer/stop-remote`, then `POST /work/stop` for web-started or revoked-device timers |
| Chat channels / history | `GET /chat/channels`, `GET /chat/channels/{id}/messages` |
| Send / edit / delete a message | `POST /chat/channels/{id}/messages` (client UUIDv7), `PATCH`/`DELETE /chat/messages/{id}` |
| Live socket | `POST /chat/tickets` (`client=MOBILE`) → `GET /chat/ws?ticket=` |
| Read state | `POST /chat/channels/{id}/read` |
| Notifications | `GET /iam/notifications`, `POST /iam/notifications/{id}/read`, `/read-all` |
| Push registry | `POST/DELETE /iam/me/push-tokens` |
| Author names | `GET /iam/users?page=1&per_page=200` |

`lib/api-client.ts` unwraps the `{ data, meta }` envelope, maps RFC 7807 problem details to
`ApiError`, refreshes proactively 30 s before expiry and once reactively on `401`.

## Verification

```bash
npm run typecheck
npm run lint
npm run version:check # marketing version + identifiers OAuth clients bind to
npm test              # 76 unit tests (api client, session, queue, sync, chat, links, push, timer)
npm run export:android
npm run smoke         # live stack: 16 auth/list assertions against the gateway
npm run smoke:chat    # live stack: 23 chat/socket/push assertions
npm run e2e           # Maestro smoke on a preview build/device (needs maestro installed)
```

`npm run smoke` needs the platform stack (`docker compose up -d`). It signs in, reads the profile
and my day, opens an item, rotates the refresh token and checks revocation.
`npm run smoke:chat` signs in as the seeded lead (a team member), picks a channel it can post to,
round-trips a message over the ticket socket (fan-out, idempotent resend, delete fan-out, ping),
then registers, lists and removes a push token and reads the notification list.

Device evidence (Android API 36 emulator, Expo Go 58.0.6, 2026-12-09): sign-in against the live
gateway, Home with the seeded assigned items, My work filters/grouping, item detail, Profile,
force-stop → unlock screen (session survived in SecureStore), password fallback, and sign-out →
force-stop → password form (session wiped).

`P2-T09` evidence on the same emulator: an online status change (AUTH-3 → In review → Blocked) and a
45-minute manual entry reached the server and Home showed `45m` logged; with the gateway stopped, a
status change and a 30-minute entry queued behind the "Offline — 2 changes will sync" banner; the
app was force-stopped and relaunched, the gateway restarted, and after signing in the queue flushed
by itself (AUTH-1 → In progress, `1h 15m` logged, banner gone). Server rows confirmed `source=MANUAL`
with client UUIDv7s. Biometric enrolment is unavailable on that emulator, so the prompt itself still
needs a physical device.

### Release builds (`P2-T13`)

`eas.json` defines **preview** (internal APK; also the build used to verify push, since Expo Go
cannot receive remote pushes) and **production** (AAB, EAS-managed keystore, auto-incremented
versions). Build with `npx eas-cli build --profile preview --platform android` after `eas init`; the
GitHub `release` workflow does the same and needs the `EXPO_TOKEN` secret. Store copy, data-safety,
App Privacy and review notes live in [`store/`](store/README.md); the whole path is
`docs/RELEASE_PIPELINES.md` in the platform repo.

### Device checklist (manual)

1. Sign in, kill the app, relaunch: the unlock screen prompts for Face ID / fingerprint.
2. Cancel the prompt and choose **Use password instead**: the password form appears, no PIN prompt.
3. Sign out: relaunch shows the password form, not the unlock screen.
4. Sign out everywhere from Profile, then try an old refresh token: the server rejects it.
5. Stop the gateway, change a status and log time: the banner counts both changes.
6. Restart the gateway and tap **Sync now**: both changes reach the server exactly once.
7. Force-stop while the queue is non-empty, relaunch and sign in: the queue still flushes.
8. Sign out with a queued change: the queue is purged and nothing is sent afterwards.
9. Open Chat, send a message: it appears immediately; a second signed-in device sees it live.
10. Receive an assignment while the app is closed, tap the push: the item opens (dev build).
11. Open a notification from the bell: the item or channel opens and the badge clears.
12. Start a timer on the desktop, open Home on the phone: the card shows the elapsed time;
    tap **Stop timer** and the desktop stops within 20 seconds with the idle segments intact.

## Before starting Phase 2 continued

Read `docs/ARCHITECTURE.md` §8, `docs/DEVELOPMENT_PLAN.md` P2, `docs/UI_UX_DESIGN.md` §9 and
`docs/MOBILE_GUIDE.md`. The offline queue is encrypted at rest (ADR-037), deep links are
API-authorised (ADR-036, MOB-04 closed), chat is live over the ticket socket, push delivers through
FCM from IAM when credentials exist (ADR-039), and the phone stops a desktop timer by queueing a
`STOP_TIMER` command (ADR-040). Release profiles and store metadata are in place (ADR-041); the next
work is mobile Google sign-in (`P2-T24`, needs the release SHA-1) and store submissions (`P2-T20`,
which needs the Apple/Google accounts and the public legal URLs).

## Licence

AGPL-3.0-or-later.
