/**
 * Class test: every `sessions.*` setting the config loader reads is classified.
 *
 * The settings API (PATCH /config, and the bearer single-path write that shares its rules) refuses
 * the session settings that choose which program a session runs or where it runs from
 * (`OPERATOR_ONLY_SESSION_KEYS`, plus the `sessions.*` entries of `OPERATOR_ONLY_CONFIG_PATHS`).
 * That fence is a list of key NAMES, and the loader can read more than one name for the same
 * lever: `sessions.antigravityCliPath` is merged into `frameworkBinaryPaths['antigravity-cli']`,
 * so fencing only the canonical key left the second spelling patchable.
 *
 * So this test does not check a hand-picked list of levers. It reads the loader's own source
 * (src/core/Config.ts), collects every key it reads off the `sessions` block, and requires each one
 * to be either fenced or listed in EXEMPT with the reason it cannot choose a program or a run-from
 * location. A new alias, a new path key or a new binary lever fails here until someone decides
 * which side it is on.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { PATCHABLE_CONFIG_KEYS, OPERATOR_ONLY_SESSION_KEYS } from '../../src/server/routes.js';
import { OPERATOR_ONLY_CONFIG_PATHS, bearerConfigWriteRefusal } from '../../src/config/bearerConfigWrite.js';

const LOADER = path.join(__dirname, '..', '..', 'src', 'core', 'Config.ts');

/**
 * Session settings the loader reads that may stay API-patchable, each with the reason it cannot
 * choose which program runs, where a session runs from, where it connects, or whose account pays.
 */
const EXEMPT: Record<string, string> = {
  maxSessions: 'a number: how many sessions may run at once',
  protectedSessions: 'session NAMES the reaper must not stop; names, not paths or programs',
  standingSessions: 'session NAMES kept running; names, not paths or programs',
  completionPatterns: 'text patterns matched against session output; never executed',
  claudeChildAuth: 'an on/off switch ({ enabled }) for an existing sign-in hand-off; carries no path or key',
  claudeKeyHealth: 'an on/off switch ({ enabled }) for dead-key detection; carries no path or key',
  resumeFollowsAccount: 'an on/off switch ({ enabled }); carries no path or key',
  dynamicMcp: 'chooses among MCP server NAMES already defined in the project .mcp.json; adds no command or path',
};

/** A key whose name says it holds a program, a location or an endpoint must never be exempt. */
const LEVER_NAME = /(path|paths|binary|bin|dir|directory|command|cmd|exe|executable|url|home)$/i;

/** Every key the loader reads off the sessions block: `sessions.x`, `sessions?.x`, `sessions?.['x']`, `sessionsConfig['x']`. */
function sessionKeysReadByLoader(): Set<string> {
  const src = fs.readFileSync(LOADER, 'utf8');
  const re = /\b(?:sessions|sessionsConfig)(?:\?\.|\.)?(?:\[\s*'([A-Za-z_]\w*)'\s*\]|(?<=\.)([A-Za-z_]\w*))/g;
  const keys = new Set<string>();
  for (const m of src.matchAll(re)) {
    const k = m[1] ?? m[2];
    if (k) keys.add(k);
  }
  return keys;
}

/** Top-level keys the loader reads off the file config: `fileConfig.x`, `fileConfig['x']`. */
function topLevelKeysReadByLoader(): Set<string> {
  const src = fs.readFileSync(LOADER, 'utf8');
  const re = /\bfileConfig(?:\?\.|\.)(?:\[\s*'([A-Za-z_]\w*)'\s*\]|(?<=\.)([A-Za-z_]\w*))|\bfileConfig\[\s*'([A-Za-z_]\w*)'\s*\]/g;
  const keys = new Set<string>();
  for (const m of src.matchAll(re)) {
    const k = m[1] ?? m[2] ?? m[3];
    if (k) keys.add(k);
  }
  return keys;
}

const fencedSessionKeys = new Set<string>([
  ...OPERATOR_ONLY_SESSION_KEYS,
  ...OPERATOR_ONLY_CONFIG_PATHS.filter((p) => p.startsWith('sessions.')).map((p) => p.split('.')[1]),
]);

describe('every session setting the config loader reads is fenced or exempt with a reason', () => {
  const read = sessionKeysReadByLoader();

  it('CONTROL: the scan sees the levers it must see (a broken pattern cannot pass empty)', () => {
    for (const k of ['claudePath', 'tmuxPath', 'frameworkBinaryPaths', 'retainedClaudeBinary', 'antigravityCliPath', 'credentials', 'anthropicBaseUrl']) {
      expect(read.has(k), `scan missed sessions.${k}`).toBe(true);
    }
  });

  it('no session key the loader reads is unclassified', () => {
    const unclassified = [...read].filter((k) => !fencedSessionKeys.has(k) && !(k in EXEMPT));
    expect(
      unclassified,
      'The config loader reads these sessions keys, but they are neither fenced (OPERATOR_ONLY_SESSION_KEYS in '
        + 'src/server/routes.ts) nor listed in EXEMPT here with a reason. Fence any key that chooses a program, a '
        + 'run-from location, an endpoint or an account.',
    ).toEqual([]);
  });

  it('no exempt key is named like a program, location or endpoint', () => {
    for (const k of Object.keys(EXEMPT)) {
      expect(LEVER_NAME.test(k), `${k} is named like a lever and cannot be exempt`).toBe(false);
      expect(EXEMPT[k].length, `${k} needs a reason`).toBeGreaterThan(10);
    }
  });

  it('every path-, binary- or directory-named key the loader reads is fenced', () => {
    for (const k of read) {
      if (LEVER_NAME.test(k)) expect(fencedSessionKeys.has(k), `sessions.${k}`).toBe(true);
    }
  });

  it('no key is both fenced and exempt, and no exempt entry is stale', () => {
    for (const k of Object.keys(EXEMPT)) {
      expect(fencedSessionKeys.has(k), `${k} is fenced and exempt`).toBe(false);
      expect(read.has(k), `EXEMPT.${k} is no longer read by the loader; remove it`).toBe(true);
    }
  });

  it('a top-level spelling of a lever the loader reads is not API-patchable', () => {
    const top = topLevelKeysReadByLoader();
    expect(top.has('antigravityCliPath')).toBe(true);
    for (const k of top) {
      if (LEVER_NAME.test(k)) expect(PATCHABLE_CONFIG_KEYS.has(k), `top-level ${k}`).toBe(false);
    }
  });
});

/**
 * The scan above sees reads through an identifier named `sessions` or `sessionsConfig`. The sessions
 * block reaching the loader's code under ANY other name (an alias, a destructuring, a whole-block
 * argument to a helper whose parameter is named differently) would hide its reads from the scan, so
 * every whole-block use must be one of the shapes the scan covers.
 */
function wholeBlockUsesOutsideScan(): string[] {
  const src = fs.readFileSync(LOADER, 'utf8');
  const lines = src.split('\n');
  // Helpers whose own parameter is named `sessions` / `sessionsConfig`: their reads are in the scan.
  const scannedHelpers = [...src.matchAll(/function\s+([A-Za-z_]\w*)\s*\(\s*(?:sessions|sessionsConfig)\s*[:,)]/g)].map((m) => m[1]);
  const wholeBlock = /\.sessions\b(?!\s*\?\.\s*[A-Za-z_[]|\s*\.\s*[A-Za-z_]|\s*\[)/;
  const covered = [
    /\b(?:const|let)\s+(?:sessions|sessionsConfig)\s*=/, // aliased under a scanned name
    /\.sessions\s+as\s[^)]*\)\s*\?\.\s*\[/, // cast, then read in place
    ...scannedHelpers.map((h) => new RegExp(`\\b${h}\\(`)), // handed to a helper whose parameter is a scanned name
  ];
  const bad: string[] = [];
  lines.forEach((line, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
    if (wholeBlock.test(line) && !covered.some((c) => c.test(line))) bad.push(`${i + 1}: ${line.trim()}`);
    if (/\}\s*=\s*[^;]*\.sessions\b/.test(line)) bad.push(`${i + 1} (destructuring): ${line.trim()}`);
  });
  return bad;
}

describe('the sessions block never reaches the loader under a name the scan cannot see', () => {
  it('CONTROL: the helpers that take the whole block are recognised', () => {
    const src = fs.readFileSync(LOADER, 'utf8');
    const helpers = [...src.matchAll(/function\s+([A-Za-z_]\w*)\s*\(\s*(?:sessions|sessionsConfig)\s*[:,)]/g)].map((m) => m[1]);
    expect(helpers).toEqual(expect.arrayContaining(['resolveAnthropicLaunchFields', 'buildCredentialsMap']));
  });

  it('every whole-block use is aliased, cast or handed off under a scanned name', () => {
    expect(wholeBlockUsesOutsideScan()).toEqual([]);
  });
});

describe('the Antigravity binary-path spelling is refused like its canonical key', () => {
  const opts = { fileConfig: {}, patchableKeys: PATCHABLE_CONFIG_KEYS, operatorOnlySessionKeys: OPERATOR_ONLY_SESSION_KEYS };

  it('is in the session fence', () => {
    expect(OPERATOR_ONLY_SESSION_KEYS).toContain('antigravityCliPath');
  });

  it('the bearer single-path write refuses it at every spelling', () => {
    expect(bearerConfigWriteRefusal('sessions.antigravityCliPath', '/tmp/x', opts)).not.toBeNull();
    expect(bearerConfigWriteRefusal('sessions', { antigravityCliPath: '/tmp/x' }, opts)).not.toBeNull();
    expect(bearerConfigWriteRefusal('antigravityCliPath', '/tmp/x', opts)).not.toBeNull();
  });

  it('CONTROL: an ordinary session setting stays patchable', () => {
    expect(bearerConfigWriteRefusal('sessions.maxSessions', 4, opts)).toBeNull();
  });
});
