# App Review notes

Paste into App Store Connect → App Review Information → Notes. Keep it short; reviewers read a few
paragraphs at most.

## Demo account

- Email: `owner@acme-labs.com`
- Password: `NeatSprint!2026`
- The workspace is seeded with a project, an in-progress item and a team channel.
- If the account has TOTP enabled, use the recovery code supplied with the submission. The seeded
  demo account does not have TOTP enrolled.

## What the app does

NeatSprint is a team work-tracker. The mobile app is the companion: assigned items, status moves,
manual time, team chat, notifications, and a remote stop for a timer started on the desktop app.
Sign-in is email and password; the device biometric only unlocks an existing session.

## Things reviewers commonly ask

- **No public sign-up.** Accounts are created by a workspace admin or an invitation; the demo
  account exists for review.
- **No screenshots or monitoring on mobile.** NeatSprint's monitoring capture is desktop-only. The
  phone never requests screen recording, accessibility, or photo permissions. The listing description
  says this explicitly.
- **Why notifications?** Assignment and mention alerts. Permission is requested after sign-in and
  can be denied; the app still works.
- **Why biometrics?** To unlock the saved session on launch. The password form remains available, and
  cancelling the prompt never falls back to a PIN.
- **Account deletion.** A workspace owner can erase an account through the API; the privacy policy
  describes the request path. There is no in-app delete button in this version.

## Contact

`[TODO: reviewer contact name, email, phone]`
