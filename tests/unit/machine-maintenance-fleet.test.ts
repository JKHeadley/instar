/**
 * Machine self-maintenance, fleet rung (docs/specs/machine-self-maintenance-fleet.eli16.md).
 *
 * Both sides of each decision: a missing setting is on and only `false` is off; the
 * owner-facing parts (enrolment offer, Restart now, the actuator) are built only on a
 * development agent; the wiring in server.ts uses exactly these two functions; the
 * development-only list, the guard manifest and the ladder registry agree; and an
 * installed CLAUDE.md section is updated once to say "every agent".
 */
import { normalizeBrowserCare } from '../../src/monitoring/machineMaintenance/BrowserCare.js';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { isMachineMaintenanceEnabled, machineCarePlan, registerMachineCare, machineCareControlsWritable, browserCareSettingsUnderMaster, type MachineCarePlan } from '../../src/monitoring/machineMaintenance/fleetScope.js';
import { DEV_GATED_FEATURES } from '../../src/core/devGatedFeatures.js';
import { GUARD_MANIFEST } from '../../src/monitoring/guardManifest.js';
import { CAPABILITY_INDEX } from '../../src/server/CapabilityIndex.js';
import { parseLadderRegistry, deriveLadderRung } from '../../src/monitoring/MaturationLadder.js';
import {
  PostUpdateMigrator,
  MACHINE_MAINTENANCE_CLAUDEMD_SECTION,
  MACHINE_WEDGE_CLAUDEMD_SECTION,
  MACHINE_BROWSER_CARE_CLAUDEMD_SECTION,
  MACHINE_MAINTENANCE_FLEET_TEXT_UPDATES,
} from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('machine maintenance on the fleet: the switch', () => {
  it('a missing setting is on, for a fleet agent as for a development agent', () => {
    expect(isMachineMaintenanceEnabled(undefined)).toBe(true);
    expect(isMachineMaintenanceEnabled(true)).toBe(true);
  });
  it('only an explicit false turns it off (the rollback switch)', () => {
    expect(isMachineMaintenanceEnabled(false)).toBe(false);
  });
});

describe('machine maintenance on the fleet: the build plan server.ts follows', () => {
  it('fleet agent, no setting: watch-only parts only; no wedge sampler, no owner parts', () => {
    expect(machineCarePlan({ enabledRaw: undefined, developmentAgent: undefined, throwaway: false })).toEqual({ watch: true, wedge: false, ownerParts: false });
  });
  it('fleet agent with an explicit true still gets no wedge sampler and no owner parts', () => {
    expect(machineCarePlan({ enabledRaw: true, developmentAgent: false, throwaway: false })).toEqual({ watch: true, wedge: false, ownerParts: false });
    expect(machineCarePlan({ enabledRaw: true, developmentAgent: 'true', throwaway: false })).toEqual({ watch: true, wedge: false, ownerParts: false });
  });
  it('development agent (control): everything it ran before', () => {
    expect(machineCarePlan({ enabledRaw: undefined, developmentAgent: true, throwaway: false })).toEqual({ watch: true, wedge: true, ownerParts: true });
  });
  it('a machine whose owner set restarts by itself gets the judging parts, whatever the agent kind; no setting, off or another word adds nothing', () => {
    const at = (byItselfRaw: unknown, more: { enabledRaw?: unknown; developmentAgent?: unknown; throwaway?: boolean } = {}) => machineCarePlan({ enabledRaw: undefined, developmentAgent: undefined, throwaway: false, ...more, byItselfRaw });
    for (const word of ['on', 'dry-run']) {
      expect(at(word), word).toEqual({ watch: true, wedge: true, ownerParts: true });
      expect(at(word, { enabledRaw: false }), word).toEqual({ watch: false, wedge: false, ownerParts: false });
      expect(at(word, { throwaway: true }), word).toEqual({ watch: false, wedge: false, ownerParts: false });
    }
    for (const other of [undefined, 'off', true, 'yes']) expect(at(other), String(other)).toEqual({ watch: true, wedge: false, ownerParts: false });
    expect(at('off', { developmentAgent: true })).toEqual({ watch: true, wedge: true, ownerParts: true });
  });
  it('explicit false: nothing, on either kind of agent', () => {
    expect(machineCarePlan({ enabledRaw: false, developmentAgent: undefined, throwaway: false })).toEqual({ watch: false, wedge: false, ownerParts: false });
    expect(machineCarePlan({ enabledRaw: false, developmentAgent: true, throwaway: false })).toEqual({ watch: false, wedge: false, ownerParts: false });
  });
  it('throwaway: nothing, whatever the switch and the agent kind', () => {
    expect(machineCarePlan({ enabledRaw: undefined, developmentAgent: true, throwaway: true })).toEqual({ watch: false, wedge: false, ownerParts: false });
    expect(machineCarePlan({ enabledRaw: true, developmentAgent: undefined, throwaway: true })).toEqual({ watch: false, wedge: false, ownerParts: false });
  });
});

describe('machine maintenance on the fleet: registerMachineCare (what server.ts and these tests drive)', () => {
  const fake = (log: string[], name: string) => () => { log.push(`build ${name}`); return { start: () => { log.push(`start ${name}`); } }; };
  const run = (plan: MachineCarePlan, withBrowser = true) => {
    const log: string[] = [];
    const out = registerMachineCare(plan, { rehearsal: fake(log, 'rehearsal'), wedge: fake(log, 'wedge'), browserCare: withBrowser ? fake(log, 'browser') : null }, {
      rehearsal: () => { log.push('register rehearsal'); }, wedge: () => { log.push('register wedge'); }, browserCare: () => { log.push('register browser'); },
    });
    return { log, out };
  };
  const plan = (enabledRaw: unknown, developmentAgent: unknown, throwaway = false) => machineCarePlan({ enabledRaw, developmentAgent, throwaway });

  it('fleet (no setting) and fleet with an explicit true: rehearsal and browser sweep only; the wedge builder is never called', () => {
    for (const p of [plan(undefined, undefined), plan(true, false)]) {
      const { log, out } = run(p);
      expect(log).toEqual(['build rehearsal', 'register rehearsal', 'start rehearsal', 'build browser', 'register browser', 'start browser']);
      expect(out.wedge).toBeNull();
      expect(out.ownerParts).toBe(false);
    }
  });
  it('development agent (control): the wedge sampler too, and the owner parts', () => {
    const { log, out } = run(plan(undefined, true));
    expect(log).toEqual(['build rehearsal', 'register rehearsal', 'build wedge', 'register wedge', 'start wedge', 'start rehearsal', 'build browser', 'register browser', 'start browser']);
    expect(out.ownerParts).toBe(true);
  });
  it('explicit false and throwaway: nothing is built', () => {
    for (const p of [plan(false, undefined), plan(false, true), plan(undefined, true, true), plan(true, undefined, true)]) {
      const { log, out } = run(p);
      expect(log).toEqual([]);
      expect(out).toEqual({ rehearsal: null, wedge: null, browserCare: null, ownerParts: false });
    }
  });
  it('off macOS there is no browser builder, and nothing breaks', () => {
    expect(run(plan(undefined, undefined), false).log).toEqual(['build rehearsal', 'register rehearsal', 'start rehearsal']);
  });
});

describe('machine maintenance on the fleet: live switches for the parts that keep running', () => {
  it('shared controls: writable only on a development agent with the switch on, read live', () => {
    let on = true;
    const fleet = machineCareControlsWritable({ enabled: () => on, developmentAgent: undefined });
    const dev = machineCareControlsWritable({ enabled: () => on, developmentAgent: true });
    expect(fleet()).toBe(false);
    expect(dev()).toBe(true);
    on = false;
    expect(dev()).toBe(false);
  });
  it('browser sweep: off when the master switch is off, even with browserCare.enabled true (read live)', () => {
    let on = true;
    const settings = browserCareSettingsUnderMaster(() => ({ enabled: true, dryRun: true }), () => on);
    expect(settings()).toEqual({ enabled: true, dryRun: true });
    on = false;
    expect(settings()).toEqual({ enabled: false, dryRun: true });
    expect(browserCareSettingsUnderMaster(() => ({ enabled: false }), () => true)()).toEqual({ enabled: false });
  });
});

describe('machine maintenance on the fleet: production wiring uses these functions', () => {
  const src = fs.readFileSync(path.resolve('src/commands/server.ts'), 'utf-8');
  const start = src.indexOf("const mmScope = await import('../monitoring/machineMaintenance/fleetScope.js');");
  const end = src.indexOf('// ── Overload admission', start);
  const block = src.slice(start, end);

  it('the switch and plan, not the development-agent gate', () => {
    expect(start).toBeGreaterThan(-1);
    expect(block).toContain("const mmEnabled = () => mmScope.isMachineMaintenanceEnabled(liveConfig.get<boolean | undefined>('machineMaintenance.enabled', undefined));");
    expect(block).toContain("const mmPlan = mmScope.machineCarePlan({ enabledRaw: liveConfig.get<boolean | undefined>('machineMaintenance.enabled', undefined), developmentAgent: config.developmentAgent, byItselfRaw: liveConfig.get<unknown>('machineMaintenance.byItself', undefined), throwaway });");
    expect(block).toContain('if (mmPlan.watch) {');
    expect(src).not.toMatch(/resolveDevAgentGate\([^)]*machineMaintenance/);
  });

  it('rehearsal, wedge sampler and browser sweep are built only as lazy builders handed to registerMachineCare', () => {
    expect(block).toContain('const buildRehearsal = () => new DrainRehearsal({');
    expect(block).toContain('const buildWedge = () => new WedgeMonitor({');
    expect(block).toContain('buildBrowserCare = () => new BrowserCareSweep({');
    expect(block).toContain('const mmParts = mmScope.registerMachineCare(mmPlan, { rehearsal: buildRehearsal, wedge: buildWedge, browserCare: buildBrowserCare }, {');
    // Built and registered nowhere else: no direct construction, registration or start outside the builders.
    for (const needle of ['new DrainRehearsal(', 'new WedgeMonitor(', 'new BrowserCareSweep(']) expect(src.split(needle).length - 1, needle).toBe(1);
    for (const needle of ['setActiveDrainRehearsal(', 'setActiveWedgeMonitor(', 'setActiveBrowserCare(', 'wedgeMonitor.start()', 'rehearsal.start()', 'browserCare.start()']) expect(block, needle).not.toContain(needle);
    // Each acting dependency of the wedge sampler sits inside its builder.
    const at = block.indexOf('const buildWedge = () => new WedgeMonitor({');
    const endAt = block.indexOf('const mmParts = mmScope.registerMachineCare(', at);
    for (const dep of ["process.kill(pid, 'SIGCONT')", "process.kill(pid, 'SIGKILL')", 'judge: makeMachineWedgeJudge(', 'raiseNotice: makeWedgeNoticeSender(']) {
      const i = block.indexOf(dep);
      expect(i, dep).toBeGreaterThan(at);
      expect(i, dep).toBeLessThan(endAt);
      expect(block.split(dep).length - 1, dep).toBe(1);
    }
  });

  it('an ordinary agent asks its own finished browsers to quit, unless its settings say dryRun', () => {
    const plan = machineCarePlan({ enabledRaw: undefined, developmentAgent: undefined, throwaway: false });
    expect(normalizeBrowserCare(undefined, plan.watch).dryRun).toBe(false);
    expect(normalizeBrowserCare({ dryRun: true }, plan.watch).dryRun).toBe(true);
  });

  it('controls are gated centrally and the browser sweep follows the master switch', () => {
    expect(block).toContain('controlsWritable: mmScope.machineCareControlsWritable({ enabled: mmEnabled, developmentAgent: config.developmentAgent }),');
    expect(block).toContain("settings: mmScope.browserCareSettingsUnderMaster(() => normalizeBrowserCare(liveConfig.get<unknown>('machineMaintenance.browserCare', undefined), mmPlan.watch), mmEnabled),");
  });

  it('the enrolment offer, Restart now, the actuator and the tap handler are built only when the registered plan says ownerParts', () => {
    const gate = block.indexOf('if (telegram && mmParts.ownerParts) {');
    expect(gate).toBeGreaterThan(-1);
    const lockReader = block.indexOf('setActiveMachineLockStateReader(new MachineLockStateReader());');
    for (const needle of ['new ec.EnrolmentController(', 'new RestartActuator(', 'new rn.RestartNowController(', 'tg.setMachineCareTapHandler(']) {
      const i = block.indexOf(needle);
      expect(i, needle).toBeGreaterThan(gate);
      expect(i, needle).toBeLessThan(lockReader);
      expect(src.split(needle).length - 1, needle).toBe(1);
    }
  });
});

describe('machine maintenance on the fleet: registries agree', () => {
  it('is no longer on the development-only list', () => {
    expect(DEV_GATED_FEATURES.map((f) => f.configPath)).not.toContain('machineMaintenance.enabled');
  });
  it('the guard manifest says it is on by default', () => {
    const row = GUARD_MANIFEST.find((g) => g.key === 'machineMaintenance.enabled');
    expect(row?.defaultEnabled).toBe(true);
  });
  it('describes why the maintenance reads may be unavailable', () => {
    const care = CAPABILITY_INDEX.find((e) => e.key === 'machineMaintenance');
    expect(care?.description).toContain('503 when the requested reader is unavailable, for example if machineMaintenance.enabled is false, this is a throwaway agent, or startup is incomplete');
  });
  it('tracks watch-only maintenance separately from the development-only controls', () => {
    const parsed = parseLadderRegistry(fs.readFileSync(path.resolve('src/data/feature-ladders.json'), 'utf-8'));
    expect(parsed.ok).toBe(true);
    const entry = parsed.ok ? parsed.registry.entries.find((e) => e.id === 'machineMaintenance') : undefined;
    expect(entry?.shippedOn?.ref).toContain('machine-self-maintenance-fleet.eli16.md');
    expect(deriveLadderRung(entry!, {}, {}).rung).toBe('fleet');
    const controls = parsed.ok ? parsed.registry.entries.find((e) => e.id === 'machineMaintenance.wedgeRestart') : undefined;
    expect(controls?.tracking.state).toBe('needed');
    expect(controls?.rungs.fleet?.metrics.map((m) => m.ref)).toMatchObject([
      { where: { outcome: 'right' }, dedupe: 'reason' },
      { where: { outcome: 'wrong' }, dedupe: 'reason' },
    ]);
    expect(deriveLadderRung(controls!, {}, {}).rung).toBe('dark');
    // Nothing set: the code keeps to its plan only and restarts nothing.
    expect(deriveLadderRung(controls!, { developmentAgent: true }, {}).rung).toBe('dry-run');
    expect(deriveLadderRung(controls!, { developmentAgent: true, machineMaintenance: { enabled: false } }, {}).rung).toBe('dark');
  });
});

type MigrationResult = { upgraded: string[]; skipped: string[]; errors: string[] };
function migrate(projectDir: string): MigrationResult {
  const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: false, projectName: 'test' });
  const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
  (m as unknown as { migrateClaudeMd(r: MigrationResult): void }).migrateClaudeMd(result);
  return result;
}

describe('machine maintenance on the fleet: existing agents are told (Migration Parity)', () => {
  let projectDir: string;
  beforeEach(() => {
    projectDir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'instar-mm-fleet-'));
    fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
  });
  afterEach(() => {
    SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/unit/machine-maintenance-fleet.test.ts:cleanup' });
  });

  it('the current sections carry only the new wording', () => {
    const current = MACHINE_MAINTENANCE_CLAUDEMD_SECTION(4042) + MACHINE_WEDGE_CLAUDEMD_SECTION(4042) + MACHINE_BROWSER_CARE_CLAUDEMD_SECTION(4042);
    // The wedge sampler stays on the development agent, and its section still says so.
    expect(current).toContain('- On a development agent, the host maintainer (one agent per login)');
    for (const [stale, now] of MACHINE_MAINTENANCE_FLEET_TEXT_UPDATES) {
      expect(current).not.toContain(stale);
      expect(current).toContain(now);
    }
  });

  it('an installed development-only section is rewritten once, then left alone', () => {
    let installed = MACHINE_MAINTENANCE_CLAUDEMD_SECTION(4042) + MACHINE_WEDGE_CLAUDEMD_SECTION(4042) + MACHINE_BROWSER_CARE_CLAUDEMD_SECTION(4042);
    for (const [stale, now] of MACHINE_MAINTENANCE_FLEET_TEXT_UPDATES) installed = installed.replace(now, stale);
    fs.writeFileSync(path.join(projectDir, 'CLAUDE.md'), '# CLAUDE.md\n' + installed);
    expect(migrate(projectDir).upgraded).toContain('CLAUDE.md: machine self-maintenance now reads on for every agent');
    const content = fs.readFileSync(path.join(projectDir, 'CLAUDE.md'), 'utf-8');
    for (const [stale, now] of MACHINE_MAINTENANCE_FLEET_TEXT_UPDATES) {
      expect(content).not.toContain(stale);
      expect(content).toContain(now);
    }
    expect(migrate(projectDir).upgraded.filter((u) => u.includes('every agent') && u.includes('machine self-maintenance'))).toEqual([]);
  });

  it('an operator-edited section without the old sentences is not touched', () => {
    fs.writeFileSync(path.join(projectDir, 'CLAUDE.md'), '# CLAUDE.md\n## Machine self-maintenance (watch-only)\nmy own words about /machine-maintenance\n');
    expect(migrate(projectDir).upgraded.filter((u) => u.includes('now reads on for every agent'))).toEqual([]);
  });
});
