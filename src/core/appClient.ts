/**
 * Self-reported mobile/desktop app client version metadata (S2560).
 *
 * Read-only evidence attached to enrollment and approval records. Never read by
 * any authorization check; malformed or missing fields are silently omitted.
 */

export interface AppClient {
  platform?: 'ios' | 'macos';
  version?: string;
  build?: string;
}

const VERSION_PATTERN = /^[0-9]{1,12}(?:\.[0-9]{1,12}){0,2}$/;

function readProp(obj: object, key: string): unknown {
  try {
    return (obj as Record<string, unknown>)[key];
  } catch {
    // @silent-fallback-ok — one unreadable field is left out; the request goes on as without it
    return undefined;
  }
}

export function readAppClient(body: unknown): AppClient | undefined {
  try {
    if (!body || typeof body !== 'object' || Array.isArray(body)) return undefined;
    const raw = readProp(body, 'appClient');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
    const out: AppClient = {};
    const platform = readProp(raw, 'platform');
    if (platform === 'ios' || platform === 'macos') out.platform = platform;
    const version = readProp(raw, 'version');
    if (typeof version === 'string' && VERSION_PATTERN.test(version)) out.version = version;
    const build = readProp(raw, 'build');
    if (typeof build === 'string' && VERSION_PATTERN.test(build)) out.build = build;
    return out.platform !== undefined || out.version !== undefined || out.build !== undefined ? out : undefined;
  } catch {
    // @silent-fallback-ok — version details are optional and never fail the request
    return undefined;
  }
}
