# Store metadata (`P2-T13` / `P2-T20`)

Everything here is the source of truth for the Play Console and App Store Connect entries, kept in
git so the submission is reviewable before the accounts exist. Nothing here is uploaded by CI; the
release engineer copies it into the consoles at `P2-T20`.

| File | Used at |
| :--- | :--- |
| [`android/listing.md`](android/listing.md) | Play Console → Main store listing |
| [`android/data-safety.md`](android/data-safety.md) | Play Console → Data safety |
| [`ios/listing.md`](ios/listing.md) | App Store Connect → App information / Version information |
| [`ios/app-privacy.md`](ios/app-privacy.md) | App Store Connect → App privacy |
| [`ios/review-notes.md`](ios/review-notes.md) | App Store Connect → App Review information |

## Blocked values

These cannot be filled until the owner provisions accounts and legal finishes:

- Developer/company name, support email, support URL, marketing URL.
- Privacy policy URL and terms URL (legal drafts exist in `legal/`; no public URL yet).
- Play Console account (one-off $25) and Apple Developer Program ($99/yr).
- Screenshots and feature graphic (`P2-T20`, generated from the branded assets in `P2-T13`).
- Content rating questionnaires (both stores) — answers are drafted in the listing files.

## Product facts the stores must see

- The mobile app is **read-first**: it shows assigned work, chat, notifications, manual time and a
  remote **Stop timer**; it does **not** capture screenshots or monitoring pixels. That is desktop
  only, and the listing must say so rather than implying phone monitoring.
- Sign-in is email + password with optional TOTP; sessions are unlocked by the device biometric.
- Data is scoped to the signed-in tenant; the app has no ads, no analytics SDK and no third-party
  tracking.
