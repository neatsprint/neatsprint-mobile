# neatsprint-mobile

NeatSprint mobile app — on-the-go visibility, manual time and collaboration.

> **Status**: planned for **Phase 2**. This repository contains scaffold notes only.

## Planned stack

| Component | Choice |
| :--- | :--- |
| Framework | React Native (Expo) + TypeScript |
| Local data | WatermelonDB (SQLite, JSI) |
| Secure storage | Expo SecureStore (Keychain/Keystore) |
| Push | Expo Push (FCM/APNs) |
| Auth | Email/password + Google, biometric unlock |

## Planned scope

- View assigned projects, items and notifications.
- Update item status and log manual time.
- Start/stop the desktop timer remotely.
- Team chat, presence and push notifications.
- Offline queue mirroring the desktop sync design.

## Explicitly excluded

Screenshot review stays desktop-only so the privacy story remains unambiguous.

## Before starting Phase 2

Read `docs/ARCHITECTURE.md` §8, `docs/DEVELOPMENT_PLAN.md` P2, and `docs/UI_UX_DESIGN.md` §9.

## Licence

AGPL-3.0-or-later.
