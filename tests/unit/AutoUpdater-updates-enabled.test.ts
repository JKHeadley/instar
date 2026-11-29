/**
 * updates.enabled: false must turn automatic installs off, even when updates.autoApply
 * is absent (it defaults to on). Found 2026-11-28 14:07: a disposable test agent whose
 * config said updates.enabled false auto-updated itself and stopped mid-preview.
 *
 * Both sides of the boundary: enabled false wins over everything; enabled true or absent
 * keeps today's behavior (autoApply as written, on when absent).
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { AutonomyProfileManager } from '../../src/core/AutonomyProfileManager.js';
import type { InstarConfig } from '../../src/core/types.js';
import { createTempProject } from '../helpers/setup.js';
import type { TempProject } from '../helpers/setup.js';
import { effectiveAutoApply } from '../../src/core/AutoUpdater.js';

describe('effectiveAutoApply', () => {
  it('enabled false turns auto-apply off when autoApply is absent', () => {
    expect(effectiveAutoApply({ enabled: false })).toBe(false);
  });
  it('enabled false wins over an explicit autoApply true', () => {
    expect(effectiveAutoApply({ enabled: false, autoApply: true })).toBe(false);
  });
  it('no updates block keeps the shipped default (on)', () => {
    expect(effectiveAutoApply(undefined)).toBe(true);
    expect(effectiveAutoApply(null)).toBe(true);
    expect(effectiveAutoApply({})).toBe(true);
  });
  it('enabled true or absent leaves autoApply as written', () => {
    expect(effectiveAutoApply({ enabled: true, autoApply: false })).toBe(false);
    expect(effectiveAutoApply({ enabled: true, autoApply: true })).toBe(true);
    expect(effectiveAutoApply({ autoApply: false })).toBe(false);
  });
  it('a non-boolean autoApply falls back to the default, and a non-false enabled does not disable', () => {
    expect(effectiveAutoApply({ autoApply: 'no' as unknown as boolean })).toBe(true);
    expect(effectiveAutoApply({ enabled: 'false' as unknown as boolean })).toBe(true);
  });
});

describe('other readers follow the same rule', () => {
  let project: TempProject;
  beforeEach(() => { project = createTempProject(); });
  afterEach(() => { project.cleanup(); });
  const cfg = (updates: Record<string, unknown>) => ({
    projectDir: '/tmp/test', stateDir: '/tmp/test/.instar', projectName: 'test', agentName: 'test-agent', updates,
  }) as unknown as InstarConfig;

  it('a collaborative agent with updates.enabled false is inferred cautious, not collaborative', () => {
    const mgr = new AutonomyProfileManager({ stateDir: project.stateDir, config: cfg({ enabled: false }) });
    expect(mgr.getProfile()).toBe('cautious');
  });

  it('a collaborative agent with updates left on keeps the collaborative profile', () => {
    const mgr = new AutonomyProfileManager({ stateDir: project.stateDir, config: cfg({}) });
    expect(mgr.getProfile()).toBe('collaborative');
  });
});
