/**
 * Machine self-maintenance on the fleet (docs/specs/machine-self-maintenance-fleet.eli16.md).
 *
 * On every agent, the parts that only read and record: the nightly paper drain and its
 * evidence rows (logs/machine-drain.jsonl), the status and lock-state routes, post-restart
 * proof and the browser sweep. None of them sends a message, calls a model or restarts anything;
 * the browser sweep asks a finished browser of the agent's own ledger to quit, never by force. A missing `machineMaintenance.enabled` is on; only an explicit
 * `false` turns the whole feature off (re-read on every tick and before any dispatch).
 *
 * The parent spec (docs/specs/machine-self-maintenance.md, "Maturation plan") keeps the fleet
 * free of the parts that reach the owner, a model or an app it did not open until live proofs L1-L7
 * pass: "No enrolment is offered and nothing restarts before then." Those stay on the
 * development agent only:
 *   - the wedge sampler: its judge (one model call per wedge condition), its owner notice
 *     (`wedgeRestart.dryRunNotice`), its gentle rung (SIGCONT when `gentleResume` is `on`)
 *     and its canary clean-up (SIGKILL of its own leftover canary);
 *   - the enrolment offer, Restart now, the restart actuator and their tap handler.
 * One other way in: an owner who sets `machineMaintenance.byItself` to `on` or `dry-run` on a
 * machine asks for restarts to be judged there, so that machine gets these parts too. No setting,
 * or `off`, adds nothing. Which of the two it is, and the yes, are checked where a restart is decided.
 * Widening this to every agent is the Phase 5 change named in that spec.
 */

/** On unless the setting is an explicit `false`. */
export function isMachineMaintenanceEnabled(raw: unknown): boolean {
  return raw !== false;
}

/** Which parts server.ts builds on this agent. */
export interface MachineCarePlan {
  /** Paper drain, evidence rows, status and lock reading, post-restart proof, browser sweep. */
  watch: boolean;
  /** Wedge sampler: model calls, an optional owner notice, SIGCONT / SIGKILL of its own canary. */
  wedge: boolean;
  /** Enrolment offer, Restart now, the restart actuator and the machine-care tap handler. */
  ownerParts: boolean;
}

export function machineCarePlan(input: { enabledRaw: unknown; developmentAgent: unknown; byItselfRaw?: unknown; throwaway: boolean }): MachineCarePlan {
  const watch = isMachineMaintenanceEnabled(input.enabledRaw) && !input.throwaway;
  const chosen = input.byItselfRaw === 'on' || input.byItselfRaw === 'dry-run';
  const judged = watch && (input.developmentAgent === true || chosen);
  return { watch, wedge: judged, ownerParts: judged };
}

/**
 * Skip, Unskip and Change window write the controls every agent on this login shares. Only a
 * development agent with the feature on (read live) writes them; a fleet agent only watches.
 */
export function machineCareControlsWritable(input: { enabled: () => boolean; developmentAgent: unknown }): () => boolean {
  return () => input.developmentAgent === true && input.enabled();
}

/** The browser sweep runs only while BOTH the master switch and `browserCare.enabled` are on (read live). */
export function browserCareSettingsUnderMaster<S extends { enabled: boolean }>(settings: () => S, enabled: () => boolean): () => S {
  return () => {
    const s = settings();
    return enabled() ? s : { ...s, enabled: false };
  };
}

interface Startable { start(): void }

/**
 * The one place the plan becomes running parts, used by server.ts and by the tests. Each part
 * is built lazily, only when the plan includes it, then registered and started.
 */
export function registerMachineCare<R extends Startable, W extends Startable, B extends Startable>(
  plan: MachineCarePlan,
  build: { rehearsal: () => R; wedge: () => W; browserCare: (() => B) | null },
  register: { rehearsal: (r: R) => void; wedge: (w: W) => void; browserCare: (b: B) => void },
): { rehearsal: R | null; wedge: W | null; browserCare: B | null; ownerParts: boolean } {
  if (!plan.watch) return { rehearsal: null, wedge: null, browserCare: null, ownerParts: false };
  const rehearsal = build.rehearsal();
  register.rehearsal(rehearsal);
  const wedge = plan.wedge ? build.wedge() : null;
  if (wedge) { register.wedge(wedge); wedge.start(); }
  rehearsal.start();
  const browserCare = build.browserCare ? build.browserCare() : null;
  if (browserCare) { register.browserCare(browserCare); browserCare.start(); }
  return { rehearsal, wedge, browserCare, ownerParts: plan.ownerParts };
}
