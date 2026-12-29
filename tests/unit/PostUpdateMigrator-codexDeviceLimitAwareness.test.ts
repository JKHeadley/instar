/**
 * Codex device-limit tripwire (docs/specs/codex-device-limit-tripwire.md §11), Migration Parity:
 * existing agents get the Subscription Pool bullet (byte-identical to generateClaudeMd) and the
 * /subscription-signin skill's device-limit lines, both idempotently.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { PostUpdateMigrator, CODEX_DEVICE_LIMIT_CLAUDEMD_BULLET as BULLET } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { generateClaudeMd } from '../../src/scaffold/templates.js';
import { SUBSCRIPTION_SIGNIN_SKILL_CONTENT as CONTENT } from '../../src/data/builtinSkillContent.js';

type MigrationResult = { upgraded: string[]; skipped: string[]; errors: string[] };
const MARKER = 'Codex device-limit tripwire';
const POOL_HEADING = '**Subscription Pool (multi-account quota + auto-swap + enrollment)** — pool prose.';
const BLOCKER = '- **Why a sign-in repair did not start** — blockers prose.';
const RULE = '- If a page says this device has reached its limit of paid accounts';
const HELPER = '- **A device-limit page:**';

let dir: string;
function migrator() {
  return new PostUpdateMigrator({ projectDir: dir, stateDir: path.join(dir, '.instar'), port: 4042, hasTelegram: false, projectName: 'test' });
}
function runClaudeMd(): MigrationResult {
  const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
  (migrator() as unknown as { migrateClaudeMd(r: MigrationResult): void }).migrateClaudeMd(result);
  return result;
}
function runSkill(): MigrationResult {
  const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
  (migrator() as unknown as Record<string, (r: MigrationResult) => void>).migrateSubscriptionSigninDeviceLimit(result);
  return result;
}
const lineOf = (text: string, start: string) => {
  const i = text.indexOf(start);
  return text.slice(i, text.indexOf('\n', i) + 1);
};
const skillFile = () => path.join(dir, '.claude', 'skills', 'subscription-signin', 'SKILL.md');
function install(content: string) {
  fs.mkdirSync(path.dirname(skillFile()), { recursive: true });
  fs.writeFileSync(skillFile(), content);
}


describe('Guidance before a second account', () => {
  it('updates only the shipped explanation and inserts the same warning once on both updates', () => {
    const before = "**Cross-Machine Account Follow-Me (WS5.2 — seamless account/quota sharing)** — When I run on more than one machine, \"log in once, the account works everywhere\" is delivered the ToS-SAFE way: each machine RE-MINTS its OWN login (operator approves once per machine; Mechanism B — default), and NO Claude OAuth token is ever copied between machines (Anthropic's ToS forbids relocating a Claude login). Only a redacted, credential-free METADATA projection of each account (id, nickname, email, provider, framework, status, quota) replicates so a peer KNOWS an account's depth/quota — the login LOCATION (configHome) and every credential field are STRIPPED and never cross the wire. A cross-machine credential SHARE (Mechanism A, sealed-transport) is fully designed but REFUSED for Anthropic by default (per-provider allowlist, default empty). Authorization is operator-mandate-gated (deny-by-default; a peer can NEVER enroll an account onto itself via the mesh), the cross-machine mandate carries an asymmetric Ed25519 issuance signature (the local HMAC proof is machine-local), de-pairing ROTATES the recipient key so old sealed credentials die, and per-account spend is lease-sliced (sum-of-leases bound). Ships DARK on the fleet, LIVE on a development agent (dogfooding); gate: `multiMachine.accountFollowMe`. Spec: `docs/specs/ws52-account-follow-me-security.md`.";
    const custom = before.replace('the ToS-SAFE way', 'according to my own instructions');
    const generated = generateClaudeMd('test', 'Test', 4040, false);
    const marker = '- **Before a second account of the same provider**';
    const warning = lineOf(generated, marker).trim();
    expect(warning).toContain('once per owner');
    expect(warning).toContain('already uses several accounts');
    const current = lineOf(generated, '**Cross-Machine Account Follow-Me (WS5.2').trim();
    expect(current).not.toContain('ToS-SAFE');
    for (const name of ['CLAUDE.md', 'AGENTS.md', 'GEMINI.md']) {
      const heading = name === 'GEMINI.md' ? custom : before;
      fs.writeFileSync(path.join(dir, name), [POOL_HEADING, '- **Enroll a new account from your phone**', heading, ''].join('\n'));
    }
    for (let pass = 0; pass < 2; pass++) {
      expect(runClaudeMd().errors).toEqual([]);
      const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
      (migrator() as unknown as { migrateFrameworkShadowCapabilities(r: MigrationResult): void }).migrateFrameworkShadowCapabilities(result);
      expect(result.errors).toEqual([]);
      for (const name of ['CLAUDE.md', 'AGENTS.md', 'GEMINI.md']) {
        const text = fs.readFileSync(path.join(dir, name), 'utf8');
        expect(text.split(marker)).toHaveLength(2);
        expect(text).toContain(warning);
        expect(text).toContain(name === 'GEMINI.md' ? custom : current);
        expect(text).not.toContain(before);
      }
    }
  });
});

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-devlimit-mig-'));
  fs.mkdirSync(path.join(dir, '.instar'), { recursive: true });
});
afterEach(() => {
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/PostUpdateMigrator-codexDeviceLimitAwareness.test.ts:cleanup' });
});

describe('CLAUDE.md — Codex device-limit tripwire bullet', () => {
  it('the template carries the bullet once, inside the Subscription Pool section, with its required facts', () => {
    const md = generateClaudeMd('test', 'Test', 4042, false);
    expect(md.split(MARKER).length - 1).toBe(1);
    expect(md).toContain(BULLET.trimEnd());
    const pool = md.indexOf('**Subscription Pool (multi-account quota');
    expect(md.indexOf(MARKER)).toBeGreaterThan(pool);
    expect(md.indexOf(MARKER)).toBeLessThan(md.indexOf('**Live Credential Re-pointing'));
    for (const fact of ['codex-device-limit', 'THIS machine', 'Jev', 'Luna', '5–60 min', 'TypeSafe', 'statusCause', 'deviceLimit',
      'logs/codex-device-limit.jsonl', 'layout decision', 'subscriptionPool.codexDeviceLimit.ignoreAccounts',
      'subscriptionPool.codexDeviceLimit.enabled', 'Proactive trigger:']) {
      expect(BULLET, fact).toContain(fact);
    }
  });

  it('inserts the bullet after the blocker bullet, and a re-run changes nothing', () => {
    const file = path.join(dir, 'CLAUDE.md');
    fs.writeFileSync(file, `# CLAUDE.md\n\n${POOL_HEADING}\n${BLOCKER}\n- **Next** — unchanged.\n`);
    const first = runClaudeMd();
    expect(first.errors).toEqual([]);
    expect(first.upgraded).toContain('CLAUDE.md: added Subscription Pool Codex device-limit tripwire bullet');
    const after = fs.readFileSync(file, 'utf-8');
    expect(after).toContain(`${BLOCKER}\n${BULLET}- **Next** — unchanged.\n`);
    const second = runClaudeMd();
    expect(second.upgraded).not.toContain('CLAUDE.md: added Subscription Pool Codex device-limit tripwire bullet');
    expect(fs.readFileSync(file, 'utf-8').split(MARKER).length - 1).toBe(1);
  });

  it('falls back to right after the section heading when the blocker bullet is absent', () => {
    const file = path.join(dir, 'CLAUDE.md');
    fs.writeFileSync(file, `# CLAUDE.md\n\n${POOL_HEADING}\n- **Other** — x.\n`);
    runClaudeMd();
    expect(fs.readFileSync(file, 'utf-8')).toContain(`${POOL_HEADING}\n${BULLET}- **Other** — x.\n`);
  });
});

describe('/subscription-signin — device-limit lines', () => {
  it('the shipped skill names the device-limit page in the hard rules and the agent-run section', () => {
    expect(CONTENT).toContain("'Device limit reached'");
    expect(CONTENT.indexOf(RULE)).toBeGreaterThan(CONTENT.indexOf('## Hard rules'));
    expect(CONTENT.indexOf(HELPER)).toBeGreaterThan(CONTENT.indexOf('### Agent-run repair'));
    expect(lineOf(CONTENT, HELPER)).toContain('"line":"device-limit"');
  });

  it('upgrades the previous version to exactly the current skill, and is idempotent', () => {
    const previous = CONTENT.replace(lineOf(CONTENT, RULE), '').replace(lineOf(CONTENT, HELPER), '');
    expect(previous).not.toContain(RULE);
    install(previous);
    const first = runSkill();
    expect(first.errors).toEqual([]);
    expect(first.upgraded).toContain('skills/subscription-signin/SKILL.md (added the device-limit hard rule and agent-run line; local edits kept)');
    expect(fs.readFileSync(skillFile(), 'utf8')).toBe(CONTENT);
    const second = runSkill();
    expect(second).toEqual({ upgraded: [], skipped: [], errors: [] });
    expect(fs.readFileSync(skillFile(), 'utf8')).toBe(CONTENT);
  });

  it('keeps local edits and reports a customised copy without the stock anchors', () => {
    install('---\nname: subscription-signin\n---\n# My own sign-in notes\n');
    const r = runSkill();
    expect(r.upgraded).toEqual([]);
    expect(r.skipped).toContain('skills/subscription-signin/SKILL.md: customized — left untouched (no device-limit lines)');
    expect(fs.readFileSync(skillFile(), 'utf8')).toBe('---\nname: subscription-signin\n---\n# My own sign-in notes\n');
  });

  it('never touches a file that is not the subscription-signin skill', () => {
    install('# something else\n- Never use an automated browser for a sign-in page.\n');
    expect(runSkill()).toEqual({ upgraded: [], skipped: [], errors: [] });
  });
});
