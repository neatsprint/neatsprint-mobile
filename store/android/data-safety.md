# Play Console → Data safety (draft)

Answer these from the shipped behaviour, not from marketing intent. Re-check before `P2-T20`.

## Does your app collect or share any of the required user data types?

**Yes** (it collects account and work data to run the service; nothing is shared for advertising).

## Data types

| Play category | Collected | Shared | Purpose | Optional? |
| :--- | :--- | :--- | :--- | :--- |
| Personal info → Email address | Yes | No | Account, sign-in, invitations | Required |
| Personal info → Name | Yes | No | Display in the workspace and chat | Required |
| App activity → Other in-app actions | Yes | No | Tasks, status changes, time entries, chat messages | Required |
| App activity → Other user-generated content | Yes | No | Team chat messages | Required |
| App info and performance → Crash logs | No | No | No crash SDK is bundled | - |
| Device or other IDs → Device or other IDs | Yes | No | Push token (FCM) to deliver notifications | Optional (notifications can be denied) |
| Photos and videos | No | No | The app has no gallery access and never uploads images | - |
| Location | No | No | - | - |
| Financial info | No | No | - | - |
| Health and fitness | No | No | - | - |

## Security practices

- Data is encrypted in transit (HTTPS/WSS only). The app has no cleartext exception.
- Tokens live in Android Keystore–backed storage (`expo-secure-store`); the offline write queue is
  encrypted with the same mechanism.
- Users can request deletion from the workspace admin; account erasure destroys the user's rows and
  monitoring data (GDPR endpoints exist in IAM/Monitoring).
- The data is not shared with third parties for advertising. Sub-processors are listed in
  `docs/legal/subprocessors.md` **TODO(legal): publish**.

## Independent security review

Not yet. Do not claim one.

## Data deletion

- In-app: **Sign out everywhere** revokes sessions; account deletion is requested from the workspace
  admin (a self-service in-app deletion flow is not shipped).
- Web: `DELETE /iam/me/erasure` flow exists for the account owner; the listing should point at the
  privacy policy rather than promise an in-app button.
