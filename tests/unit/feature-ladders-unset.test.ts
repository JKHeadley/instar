/**
 * Every plain switch on the ladder says what "unset" means, and the code agrees
 * (docs/specs/gap-fix-ladder-truth.md section 2.1).
 *
 * The ladder used to send every unset switch through the development-agent gate, so on Echo a
 * switch the code reads as `=== true` showed as live while nothing ran it. Each plain-switch
 * entry outside DEV_GATED_FEATURES now declares `unset` (off, on or dev-gated), and this test
 * holds that declaration to every read of its path in src/:
 *   - a read the scanner traces to the agent config must not contradict it;
 *   - a read it cannot trace (a parameter, an accessor, a value passed between functions) is
 *     pinned below, one by one, and must still exist with the recorded form;
 *   - an entry with no read at all must be in NO_READER_YET.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

import { parseLadderRegistry, type LadderEntry } from '../../src/monitoring/MaturationLadder.js';
import { readShippedRegistry } from '../../src/monitoring/MaturationLadderService.js';
import { DEV_GATED_FEATURES } from '../../src/core/devGatedFeatures.js';
import { scanSource, stripSwitch, devGatedPaths, instarConfigKeys, CONFIG_PROPERTY_ROOTS } from '../../scripts/lib/config-read-scan.mjs';

const ROOT = path.resolve(__dirname, '../..');
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');

type Form = 'opt-in' | 'on-unless-false' | 'practice-unless-false' | 'dev-gate' | 'default-object' | 'default-on' | 'other';
interface Read { key: string; form: Form; path: string | null; line: number; expr: string }
interface Pin { entry: string; role: 'enabled' | 'dryRun'; file: string; expr: string; form: Form; means: 'off' | 'on' | 'dev-gated' | 'practice'; why: string }

/** Reads the scanner cannot trace to the agent config, with what each one means. */
const PINNED: Pin[] = [
  { entry: 'apprenticeship.stallCoverageGate', role: 'enabled', file: 'src/core/ApprenticeshipStallGate.ts', expr: '(block.enabled as boolean | undefined) ?? STALL_GATE_DEFAULT.enabled', form: 'other', means: 'on', why: 'STALL_GATE_DEFAULT is { enabled: true, dryRun: true }' },
  { entry: 'apprenticeship.stallCoverageGate', role: 'dryRun', file: 'src/core/ApprenticeshipStallGate.ts', expr: '(block.dryRun as boolean | undefined) ?? STALL_GATE_DEFAULT.dryRun', form: 'other', means: 'practice', why: 'STALL_GATE_DEFAULT.dryRun is true' },
  { entry: 'monitoring.codexArmSessionSweeper', role: 'enabled', file: 'src/monitoring/CodexArmSessionSweeper.ts', expr: '!this.cfg.enabled', form: 'opt-in', means: 'on', why: 'cfg is merged over DEFAULT_CODEX_ARM_SESSION_SWEEPER_CONFIG, whose enabled is true' },
  { entry: 'monitoring.codexArmSessionSweeper', role: 'dryRun', file: 'src/monitoring/CodexArmSessionSweeper.ts', expr: 'dryRun: true', form: 'default-object', means: 'practice', why: 'the code default object runs it in practice' },
  { entry: 'subscriptionPool.proactiveSwap.antiThrash', role: 'enabled', file: 'src/core/SwapAntiThrash.ts', expr: 'block?.enabled ?? true', form: 'on-unless-false', means: 'on', why: 'block is the antiThrash config passed in' },
  { entry: 'subscriptionPool.proactiveSwap.antiThrash', role: 'dryRun', file: 'src/core/SwapAntiThrash.ts', expr: 'block?.dryRun ?? true', form: 'practice-unless-false', means: 'practice', why: 'same block' },
  { entry: 'workBoard.agentWorkCards', role: 'enabled', file: 'src/core/WorkBoardService.ts', expr: 'rc.enabled !== false', form: 'on-unless-false', means: 'on', why: 'rc is workBoard.requestCards' },
  { entry: 'userIntentAlignment.enabled', role: 'enabled', file: 'src/intentAlignment/runtime.ts', expr: 'resolveDevAgentGate(config?.userIntentAlignment?.enabled, config)', form: 'dev-gate', means: 'dev-gated', why: 'config is a narrow parameter and the caller must also have an owner channel' },
  { entry: 'projectApps.builtin', role: 'enabled', file: 'src/core/ProjectAppStore.ts', expr: 'resolveDevAgentGate(config?.projectApps?.enabled, config)', form: 'dev-gate', means: 'dev-gated', why: 'config is an untyped parameter' },
  { entry: 'projectApps.custom', role: 'enabled', file: 'src/server/ProjectAppSandbox.ts', expr: 'resolveDevAgentGate(config?.projectApps?.custom?.enabled, config ?? {})', form: 'dev-gate', means: 'dev-gated', why: 'config is an untyped parameter' },
  { entry: 'multiMachine.stateSync.conversationGraphSuggestions', role: 'enabled', file: 'src/commands/server.ts', expr: '_stateSyncStoresBase?.conversationGraphSuggestions?.enabled !== false', form: 'on-unless-false', means: 'on', why: 'stores read from multiMachine.stateSync' },
  { entry: 'multiMachine.stateSync.telegramTopicNames', role: 'enabled', file: 'src/commands/server.ts', expr: '_stateSyncStoresBase?.telegramTopicNames?.enabled !== false', form: 'on-unless-false', means: 'on', why: 'stores read from multiMachine.stateSync' },
  { entry: 'toneGate.siblingReach', role: 'enabled', file: 'src/server/routes.ts', expr: 'toneGate?.siblingReach?.enabled', form: 'other', means: 'dev-gated', why: 'read into a local (boot), then passed to resolveDevAgentGate(live ?? boot, ctx.config)' },
  { entry: 'local-verify-borrowed-unit-slices', role: 'enabled', file: 'src/localVerify/helper/helperConfig.ts', expr: 'r.enabled !== true', form: 'opt-in', means: 'off', why: 'r is the parsed monitoring.localVerify.helper value' },
  { entry: 'projectMomentum.purposeReview', role: 'enabled', file: 'src/core/PurposeReviewRecords.ts', expr: 'b.enabled === true', form: 'opt-in', means: 'off', why: 'b is the purposeReview block' },
  { entry: 'monitoring.localVerify.selfHeal', role: 'enabled', file: 'src/localVerify/lineSteward/wiring.ts', expr: 'resolveDevAgentGate(lv.selfHeal?.enabled, config as never)', form: 'dev-gate', means: 'dev-gated', why: 'lv is monitoring.localVerify' },
  { entry: 'commitments.checkInReminder', role: 'enabled', file: 'src/server/routes.ts', expr: 'resolveDevAgentGate(cfg?.enabled, ctx.config)', form: 'dev-gate', means: 'dev-gated', why: 'cfg comes from the checkInReminderConfig() accessor' },
  { entry: 'commitments.checkInReminder', role: 'dryRun', file: 'src/server/routes.ts', expr: 'cfg?.dryRun !== false', form: 'practice-unless-false', means: 'practice', why: 'same accessor' },
  { entry: 'threadline.refuseDowngrade', role: 'enabled', file: 'src/threadline/refuseDowngrade.ts', expr: 'live.enabled ?? block?.enabled ?? REFUSE_DOWNGRADE_DEFAULT.enabled', form: 'other', means: 'on', why: 'REFUSE_DOWNGRADE_DEFAULT.enabled is true' },
  { entry: 'notifications.selectivity.digest', role: 'enabled', file: 'src/messaging/NotificationSelectivityGate.ts', expr: 'this.config().digest?.enabled === true', form: 'opt-in', means: 'off', why: 'this.config() is notifications.selectivity' },
  { entry: 'notifications.selectivity.digest', role: 'dryRun', file: 'src/messaging/NotificationSelectivityGate.ts', expr: 'config.dryRun === false', form: 'practice-unless-false', means: 'practice', why: 'the digest acts only when the selectivity gate enforces (enabled and dryRun false)' },
  { entry: 'mentor.autonomousFix', role: 'enabled', file: 'src/scheduler/MentorOnboardingRunner.ts', expr: 'cfg.autonomousFix?.enabled === true', form: 'opt-in', means: 'off', why: 'cfg is the mentor block' },
  { entry: 'monitoring.diskSteward.prune', role: 'enabled', file: 'src/monitoring/diskSteward/wiring.ts', expr: 'dsCfg().prune?.enabled === true', form: 'opt-in', means: 'off', why: 'dsCfg() reads monitoring.diskSteward' },
  { entry: 'multiMachine.stateSync.threadlinePairing', role: 'enabled', file: 'src/threadline/pairingReplicationWiring.ts', expr: 'ss?.threadlinePairing?.enabled === true', form: 'opt-in', means: 'off', why: 'replication switches on only from this raw check' },
  { entry: 'multiMachine.stateSync.sessionTranscripts', role: 'enabled', file: 'src/core/devAgentGate.ts', expr: 'resolveDevAgentGate(flags.enabled, config)', form: 'dev-gate', means: 'dev-gated', why: 'resolveStateSyncStores gates every stateSync store; its reader uses the resolved map' },
  { entry: 'routingSpend.money', role: 'enabled', file: 'src/server/AgentServer.ts', expr: 'moneyCfg?.enabled === true', form: 'opt-in', means: 'off', why: 'moneyCfg is routingSpend.money' },
  { entry: 'monitoring.resumeQueue', role: 'dryRun', file: 'src/commands/server.ts', expr: 'rqCfg.dryRun ?? !resolveDevAgentGate(undefined, config)', form: 'other', means: 'practice', why: 'practice by default on the fleet; live by default on a development agent' },
  { entry: 'threadline.refuseDowngrade', role: 'dryRun', file: 'src/threadline/refuseDowngrade.ts', expr: 'live.dryRun ?? block?.dryRun', form: 'practice-unless-false', means: 'practice', why: 'compared !== false' },
];

/** Entries whose switch nothing reads yet: a switch that does nothing (Gap Fixes defect 6). */
const NO_READER_YET: Record<string, string> = {
  meetingTranscript: 'spec only today (its tracking plan); reported to Gap Fixes as a switch that does nothing',
  'prGate.classClosure': 'read only by the CI scripts (scripts/class-closure-lint.mjs, scripts/lint-no-unregistered-self-action.js) as === true, not by src/',
};

/** Traced reads that disagree with the declaration and are known to be harmless, with why. */
const ACCEPTED_CONTRADICTIONS: Array<{ entry: string; file: string; expr: string; why: string }> = [
  { entry: 'remoteDesktop', file: 'src/server/routes.ts', expr: 'ctx.config.remoteDesktop?.enabled === false', why: 'an early out; desktop access is only built when enabled === true (AgentServer), so unset is off' },
];

function entries(): LadderEntry[] {
  const parsed = parseLadderRegistry(readShippedRegistry());
  if (!parsed.ok) throw new Error(`shipped registry invalid: ${parsed.reason}`);
  return parsed.registry.entries;
}

function srcFiles(): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const f of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) {
      const p = `${d}/${f.name}`;
      if (f.isDirectory()) walk(p);
      else if (p.endsWith('.ts') && !p.endsWith('.d.ts')) out.push(p);
    }
  };
  walk('src');
  return out;
}

const list = entries();
// The registry proper (not DARK_GATE_EXCLUSIONS): the ladder's reader uses exactly this list.
const gated = new Set(DEV_GATED_FEATURES.map(f => stripSwitch(f.configPath)));
void devGatedPaths;
const plain = list.filter(e => e.flag && e.flag.on === undefined && !e.flag.runsEverywhere);
const declared = plain.filter(e => e.flag!.unset);

/** Every resolved read of a declared path, per entry and role. Parsed once (prefiltered by text). */
const resolved = (() => {
  const keys: Set<string> = instarConfigKeys(read('src/core/types.ts'));
  for (const e of list) if (e.flag) keys.add(e.flag.path.split('.')[0]);
  const exactPaths = new Set(list.filter(e => e.flag && !/\.(enabled|dryRun)$/.test(e.flag.path)).map(e => e.flag!.path));
  const byPath = new Map(declared.map(e => [stripSwitch(e.flag!.path), e]));
  const lastSegs = [...byPath.keys()].map(p => p.split('.').pop()!);
  const out = new Map<string, Array<Read & { file: string; role: 'enabled' | 'dryRun' }>>();
  for (const f of srcFiles()) {
    const text = read(f);
    if (!lastSegs.some(s => text.includes(s))) continue;
    for (const r of scanSource(f, text, { topLevelKeys: keys, exactPaths }) as Read[]) {
      if (!r.path) continue;
      const e = byPath.get(stripSwitch(r.path));
      if (!e) continue;
      const role = r.key === 'dryRun' && !e.flag!.path.endsWith('.dryRun') ? 'dryRun' : 'enabled';
      const k = `${e.id}|${role}`;
      out.set(k, [...(out.get(k) ?? []), { ...r, file: f, role }]);
    }
  }
  return out;
})();

describe('every plain ladder switch declares what unset means', () => {
  it('declares unset on every plain switch outside the dev-gated registry', () => {
    const missing = plain.filter(e => !e.flag!.unset && !gated.has(stripSwitch(e.flag!.path))).map(e => e.id);
    expect(missing, `declare flag.unset (off, on or dev-gated) in src/data/feature-ladders.json for: ${missing.join(', ')}`).toEqual([]);
  });

  it('no traced read contradicts a declared value', () => {
    const bad: string[] = [];
    for (const e of declared) {
      const reads = resolved.get(`${e.id}|enabled`) ?? [];
      const u = e.flag!.unset;
      for (const r of reads) {
        if (ACCEPTED_CONTRADICTIONS.some(a => a.entry === e.id && r.file === a.file && r.expr.includes(a.expr))) continue;
        // An opt-in beside a gate read is a consumer of the gated value, not a contradiction.
        if (u === 'off' && (r.form === 'on-unless-false' || r.form === 'dev-gate')) bad.push(`${e.id} (off): ${r.file}:${r.line} ${r.form} ${r.expr}`);
        if (u === 'on' && (r.form === 'opt-in' || r.form === 'dev-gate')) bad.push(`${e.id} (on): ${r.file}:${r.line} ${r.form} ${r.expr}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('a dev-gated declaration has a gate read, traced or pinned', () => {
    const bad = declared.filter(e => e.flag!.unset === 'dev-gated'
      && !(resolved.get(`${e.id}|enabled`) ?? []).some(r => r.form === 'dev-gate')
      && !PINNED.some(p => p.entry === e.id && p.role === 'enabled' && p.means === 'dev-gated')).map(e => e.id);
    expect(bad).toEqual([]);
  });

  it('every declared entry has a read, traced or pinned, or is listed as having none', () => {
    const none = declared.filter(e => !(resolved.get(`${e.id}|enabled`) ?? []).length
      && !PINNED.some(p => p.entry === e.id && p.role === 'enabled') && !NO_READER_YET[e.id]).map(e => e.id);
    expect(none).toEqual([]);
  });

  it('every pinned read still exists with its recorded form, and agrees with its entry', () => {
    const problems: string[] = [];
    for (const p of PINNED) {
      const e = list.find(x => x.id === p.entry);
      if (!e?.flag) { problems.push(`${p.entry}: not a ladder entry with a flag`); continue; }
      if (p.role === 'enabled' && e.flag.unset !== p.means) problems.push(`${p.entry}: pinned as ${p.means} but declared ${e.flag.unset}`);
      if (p.role === 'dryRun' && p.means === 'practice' && e.flag.dryRunDefault !== true) problems.push(`${p.entry}: practice read pinned but dryRunDefault is not true`);
      const reads = scanSource(p.file, read(p.file), { topLevelKeys: new Set() }) as Read[];
      if (!reads.some(r => r.expr.includes(p.expr) && r.form === p.form)) problems.push(`${p.entry}: ${p.file} no longer has "${p.expr}" as ${p.form}`);
    }
    expect(problems).toEqual([]);
  });

  it('every dryRunDefault entry has a practice-unless-false read, traced or pinned', () => {
    const bad = list.filter(e => e.flag?.dryRunDefault === true && e.flag.unset
      && !(resolved.get(`${e.id}|dryRun`) ?? []).some(r => r.form === 'practice-unless-false')
      && !PINNED.some(p => p.entry === e.id && p.role === 'dryRun' && p.means === 'practice')).map(e => e.id);
    expect(bad).toEqual([]);
  });

  it('NO_READER_YET entries really have no read', () => {
    for (const id of Object.keys(NO_READER_YET)) {
      const e = list.find(x => x.id === id)!;
      const tail = stripSwitch(e.flag!.path);
      // The registry and type declarations name every path; a reader is anything else.
      const hits = srcFiles().filter(f => !f.startsWith('src/data/') && !f.endsWith('types.ts') && f !== 'src/core/devGatedFeatures.ts' && read(f).includes(tail));
      expect(hits, `${id} has a reader now: move it out of NO_READER_YET`).toEqual([]);
    }
  });

  it('the property roots the scanner trusts still type config as the agent config', () => {
    const checks: Array<[string, RegExp]> = [
      ['src/server/AgentServer.ts', /private\s+config\s*:\s*InstarConfig/],
      ['src/lifeline/TelegramLifeline.ts', /projectConfig\s*:\s*ReturnType<typeof loadConfig>/],
      ['src/server/routes.ts', /\bconfig\s*:\s*InstarConfig\b/],
    ];
    for (const [file, re] of checks) expect(re.test(read(file)), `${file} no longer types config as the agent config`).toBe(true);
    expect((CONFIG_PROPERTY_ROOTS as Array<{ object: string }>).map(r => r.object).sort()).toEqual(['ctx', 'deps', 'options', 'routeCtx', 'this', 'this'].sort());
  });
});
