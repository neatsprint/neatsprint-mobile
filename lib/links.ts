/**
 * Deep-link routing (ADR-036, security gate MOB-04).
 *
 * Links carry **ids only** and are never trusted for access: the target screen calls the API,
 * which scopes every read by tenant and team membership. Unknown or malformed links resolve to
 * `unknown` and the app falls through to the not-found screen instead of guessing a destination.
 *
 * Accepted inputs:
 * - `neatsprint://item/<uuid>`, `neatsprint://channel/<uuid>`, `neatsprint://notifications`
 * - same paths without a host (`neatsprint:///item/<uuid>`)
 * - web-style notification links such as `/projects/<uuid>/backlog?item=<uuid>`
 * - absolute `https://` links to the same paths
 */
export type DeepLinkTarget =
  | { kind: 'item'; id: string }
  | { kind: 'channel'; id: string }
  | { kind: 'notifications' }
  | { kind: 'home' }
  | { kind: 'unknown' };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

function idTarget(kind: 'item' | 'channel', raw: string | null | undefined): DeepLinkTarget {
  return isUuid(raw) ? { kind, id: raw.toLowerCase() } : { kind: 'unknown' };
}

function fromSegments(path: string, search: URLSearchParams): DeepLinkTarget {
  const segments = path
    .split('/')
    .map((segment) => segment.trim())
    .filter(Boolean)
    .map((segment) => decodeURIComponent(segment));

  // Web backlog links carry the item as a query parameter; the path alone is a project.
  const itemParam = search.get('item');
  if (itemParam) {
    return idTarget('item', itemParam);
  }
  const channelParam = search.get('channel');
  if (channelParam) {
    return idTarget('channel', channelParam);
  }

  const [head, second, third] = segments;
  switch (head) {
    case 'item':
    case 'items':
      return idTarget('item', second);
    case 'channel':
    case 'chat':
      return idTarget('channel', second);
    case 'projects':
      // `/projects/<id>/items/<item id>`
      if (third === 'items' || third === 'backlog') {
        return third === 'items' ? idTarget('item', segments[3]) : { kind: 'home' };
      }
      return { kind: 'unknown' };
    case 'me':
      return second === 'notifications' ? { kind: 'notifications' } : { kind: 'unknown' };
    case 'notifications':
      return { kind: 'notifications' };
    case 'home':
    case undefined:
      return { kind: 'home' };
    default:
      return { kind: 'unknown' };
  }
}

export function parseDeepLink(input: string | null | undefined): DeepLinkTarget {
  const raw = (input ?? '').trim();
  if (!raw) {
    return { kind: 'unknown' };
  }

  // Custom scheme: `neatsprint://item/<id>` and `neatsprint:///item/<id>` both carry the path
  // after the authority part, which may be empty.
  if (/^neatsprint:\/\//i.test(raw)) {
    const rest = raw.replace(/^neatsprint:\/\//i, '');
    const withoutQuery = rest.split('#')[0] ?? '';
    const [pathPart, queryPart] = withoutQuery.split('?');
    return fromSegments(pathPart ?? '', new URLSearchParams(queryPart ?? ''));
  }

  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      // A bare `https://host/` is not a NeatSprint route; only the custom scheme has a root.
      if ((url.pathname === '/' || url.pathname === '') && url.search === '') {
        return { kind: 'unknown' };
      }
      return fromSegments(url.pathname, url.searchParams);
    } catch {
      return { kind: 'unknown' };
    }
  }

  if (raw.startsWith('/')) {
    const [pathPart, queryPart] = raw.split('#')[0]!.split('?');
    return fromSegments(pathPart ?? '', new URLSearchParams(queryPart ?? ''));
  }

  return { kind: 'unknown' };
}

/** Router path for a resolved target, or null when the app should not navigate. */
export function hrefForTarget(target: DeepLinkTarget): string | null {
  switch (target.kind) {
    case 'item':
      return `/item/${target.id}`;
    case 'channel':
      return `/chat/${target.id}`;
    case 'notifications':
      return '/notifications';
    case 'home':
      return '/(tabs)';
    default:
      return null;
  }
}

/** Convenience for a notification row's `link` field. */
export function hrefForNotificationLink(link: string | null | undefined): string | null {
  return hrefForTarget(parseDeepLink(link));
}
