/**
 * Runtime configuration.
 *
 * The API base URL is read from `EXPO_PUBLIC_API_URL` (Expo inlines `EXPO_PUBLIC_*` at build
 * time). The default targets the local gateway, which is reachable from a simulator but **not**
 * from a physical phone: point the phone at the development machine's LAN address instead, e.g.
 * `EXPO_PUBLIC_API_URL=http://192.168.1.20:8000/api/v1`.
 */
const DEFAULT_API_BASE_URL = 'http://localhost:8000/api/v1';

function stripTrailingSlash(value: string): string {
	return value.replace(/\/+$/, '');
}

export const API_BASE_URL = stripTrailingSlash(
	process.env.EXPO_PUBLIC_API_URL ?? DEFAULT_API_BASE_URL,
);

export const WEB_BASE_URL = stripTrailingSlash(
	process.env.EXPO_PUBLIC_WEB_URL ?? 'http://localhost:3000',
);

/**
 * The chat socket lives next to the REST API, so it shares the same host and prefix.
 * `http`→`ws`, `https`→`wss`.
 */
export const WS_BASE_URL = API_BASE_URL.replace(/^http(s?):\/\//, 'ws$1://');

/** Timeout for a single HTTP request. Uploads arrive with P2-T09. */
export const REQUEST_TIMEOUT_MS = 15_000;

/** Refresh an access token this long before it actually expires. */
export const TOKEN_REFRESH_SKEW_MS = 30_000;

/** Deep-link scheme registered in app.json. */
export const DEEP_LINK_SCHEME = 'neatsprint';

/** One place to see what this build can do, shown on the profile screen. */
export const APP_VERSION = '0.1.0';
