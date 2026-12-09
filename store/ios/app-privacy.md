# App Store Connect → App privacy (draft)

## Tracking

**No.** The app has no advertising or analytics SDK, and does not use the IDFA.

## Data linked to the user

| Category | Type | Linked | Purposes |
| :--- | :--- | :--- | :--- |
| Contact info | Email address | Yes | App functionality (account, sign-in) |
| Contact info | Name | Yes | App functionality (workspace display, chat) |
| User content | Other user content | Yes | App functionality (tasks, time entries, chat messages) |
| Identifiers | Device ID | Yes | App functionality (push token) |
| Usage data | Product interaction | No | Not collected by the app |

The push token is a Firebase Cloud Messaging token, stored against the user to deliver
notifications. It is deleted when the user signs out on that device.

## Data not linked to the user

None.

## Data used for tracking

None. No data is shared with data brokers or used for cross-app advertising.

## Notes for the reviewer

- Screenshots and monitoring evidence are **not** collected by this app. The desktop agent (a
  separate product) captures them; the phone cannot request or view them.
- Account erasure is available to the workspace owner through the API; a self-service screen is not
  shipped in this version, so the privacy policy explains the request path.
