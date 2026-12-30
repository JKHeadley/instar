/**
 * Migration parity for the multiMachine.seamlessness coherence flags (WS3 / WS4.1 /
 * WS4.3) re-gated to the developmentAgent gate on 2026-06-13 (operator directive
 * topic 13481: "NOTHING should ship dark on development agents").
 *
 * Only active switches have their default false values removed.
 *
 * U4.1 (docs/specs/u4-1-pin-persistence.md §5, R-r2-4): ws13Reconcile was REMOVED
 * from the strip list by the pin-persistence graduation PR — an explicit
 * `ws13Reconcile: false` is now the operator's DURABLE rollback lever ("re-darken
 * the ws13 flags") and must SURVIVE every migrator run. The old strip could not
 * distinguish the operator's darken from a default-shaped false, so it silently
 * undid the rollback on the next update. This suite locks BOTH directions.
 */
import { describe, it, expect } from 'vitest';
import { migrateConfigSeamlessnessDevGate } from '../../src/core/PostUpdateMigrator.js';
import { applyDefaults, getMigrationDefaults } from '../../src/config/ConfigDefaults.js';
import { resolveDevAgentGate } from '../../src/core/devAgentGate.js';

const FLAGS = [
  'ws3OneVoice',
  'ws41DurableAck',
  'ws43RoleGuard',
] as const;

function oldDefaultConfig(): Record<string, any> {
  return {
    multiMachine: {
      seamlessness: {
        ...Object.fromEntries(FLAGS.map((f) => [f, false])),
      },
    },
  };
}

describe('migrateConfigSeamlessnessDevGate', () => {
  it('strips default false values from the three gated flags', () => {
    const cfg = oldDefaultConfig();
    expect(migrateConfigSeamlessnessDevGate(cfg)).toBe(true);
    expect(cfg.multiMachine.seamlessness).toBeUndefined();
  });

  it('U4.1 R-r2-4: an explicit ws13Reconcile:false (the operator rollback lever) SURVIVES migration', () => {
    const cfg: Record<string, any> = {
      multiMachine: {
        seamlessness: {
          ...Object.fromEntries(FLAGS.map((f) => [f, false])),
          ws13Reconcile: false, // the operator's re-darken — must NOT be stripped
        },
      },
    };
    expect(migrateConfigSeamlessnessDevGate(cfg)).toBe(true); // the 4 gated flags still strip
    expect(cfg.multiMachine.seamlessness.ws13Reconcile).toBe(false); // the lever survives
    // And it stays dark even on a dev agent — the operator darken WINS the gate.
    const dev: Record<string, any> = { developmentAgent: true, ...cfg };
    expect(resolveDevAgentGate(dev.multiMachine.seamlessness.ws13Reconcile, dev)).toBe(false);
    // Idempotent: a second run has nothing more to strip and still leaves the lever.
    expect(migrateConfigSeamlessnessDevGate(cfg)).toBe(false);
    expect(cfg.multiMachine.seamlessness.ws13Reconcile).toBe(false);
  });

  it('keeps non-default tunables when stripping only the flags (block not emptied)', () => {
    const cfg: Record<string, any> = {
      multiMachine: {
        seamlessness: {
          ...Object.fromEntries(FLAGS.map((f) => [f, false])),
          ws3DwellMs: 60000, // a tunable, not a gate — left alone
        },
      },
    };
    expect(migrateConfigSeamlessnessDevGate(cfg)).toBe(true);
    for (const f of FLAGS) {
      expect(Object.prototype.hasOwnProperty.call(cfg.multiMachine.seamlessness, f), `${f} stripped`).toBe(false);
    }
    expect(cfg.multiMachine.seamlessness.ws3DwellMs).toBe(60000);
  });

  it('after strip + applyDefaults, the flags resolve LIVE on a dev agent and DARK on the fleet', () => {
    const dev: Record<string, any> = { developmentAgent: true, ...oldDefaultConfig() };
    migrateConfigSeamlessnessDevGate(dev);
    applyDefaults(dev, getMigrationDefaults('standalone'));
    const devSeam = dev.multiMachine?.seamlessness ?? {};
    for (const f of FLAGS) {
      expect(resolveDevAgentGate(devSeam[f], dev), `${f} live on dev`).toBe(true);
    }

    const fleet: Record<string, any> = { developmentAgent: false, ...oldDefaultConfig() };
    migrateConfigSeamlessnessDevGate(fleet);
    applyDefaults(fleet, getMigrationDefaults('standalone'));
    const fleetSeam = fleet.multiMachine?.seamlessness ?? {};
    for (const f of FLAGS) {
      expect(resolveDevAgentGate(fleetSeam[f], fleet), `${f} dark on fleet`).toBe(false);
    }
  });

  it('is idempotent (a second run finds nothing default-shaped to strip)', () => {
    const cfg = oldDefaultConfig();
    expect(migrateConfigSeamlessnessDevGate(cfg)).toBe(true);
    expect(migrateConfigSeamlessnessDevGate(cfg)).toBe(false);
  });

  it('leaves an operator-set explicit true entirely alone (reach is not authority)', () => {
    const cfg: Record<string, any> = {
      multiMachine: { seamlessness: { ws3OneVoice: true, ws43JournalLease: true } },
    };
    expect(migrateConfigSeamlessnessDevGate(cfg)).toBe(false);
    expect(cfg.multiMachine.seamlessness.ws3OneVoice).toBe(true);
    expect(cfg.multiMachine.seamlessness.ws43JournalLease).toBe(true);
  });

  it('leaves both obsolete journal settings untouched', () => {
    const cfg: Record<string, any> = {
      multiMachine: { seamlessness: { ws43JournalLease: false, ws43JournalLeaseDryRun: true } },
    };
    expect(migrateConfigSeamlessnessDevGate(cfg)).toBe(false);
    expect(cfg.multiMachine.seamlessness.ws43JournalLeaseDryRun).toBe(true);
  });

  it('migrates only the flags present (a partial config strips just what is default-shaped)', () => {
    const cfg: Record<string, any> = {
      multiMachine: {
        seamlessness: {
          ws3OneVoice: false, // strip
          ws43RoleGuard: true, // operator-on, leave
        },
      },
    };
    expect(migrateConfigSeamlessnessDevGate(cfg)).toBe(true);
    expect(Object.prototype.hasOwnProperty.call(cfg.multiMachine.seamlessness, 'ws3OneVoice')).toBe(false);
    expect(cfg.multiMachine.seamlessness.ws43RoleGuard).toBe(true);
  });

  it('returns false (no-op) on a config with no seamlessness block (single-machine / fresh)', () => {
    expect(migrateConfigSeamlessnessDevGate({})).toBe(false);
    expect(migrateConfigSeamlessnessDevGate({ multiMachine: {} })).toBe(false);
    expect(migrateConfigSeamlessnessDevGate({ multiMachine: { seamlessness: {} } })).toBe(false);
  });
});
