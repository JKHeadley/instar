/**
 * Antigravity parity, batch 1: five places that read only Claude's or Codex's
 * shape and so mishandled an Antigravity session or agent.
 *
 * - PresenceProxy.detectSessionFinished reads a framework's own idle proof.
 * - doctorSessionRefusal never starts a Claude doctor for an agent without Claude.
 * - ThreadResumeMap never walks other frameworks' transcript layouts.
 * - mainDoor does not call an Antigravity-primary agent's main door Claude.
 * - ensureFrameworkIdentityFile writes Antigravity's AGENTS.md.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const probes = vi.hoisted(() => ({ codex: 0, gemini: 0 }));
vi.mock('../../src/providers/adapters/openai-codex/observability/sessionPaths.js', async (orig) => ({
  ...(await orig<object>()),
  findRolloutFileSync: () => { probes.codex += 1; return null; },
}));
vi.mock('../../src/providers/adapters/gemini-cli/observability/sessionPaths.js', async (orig) => ({
  ...(await orig<object>()),
  findGeminiSessionFileSync: () => { probes.gemini += 1; return null; },
}));

import { detectSessionFinished } from '../../src/monitoring/PresenceProxy.js';
import { getActivitySignal, listActivitySignals } from '../../src/monitoring/frameworkActivitySignals.js';
import { doctorSessionRefusal } from '../../src/lifeline/TelegramLifeline.js';
import { ThreadResumeMap } from '../../src/threadline/ThreadResumeMap.js';
import { mainDoor, secondDoorCandidates, withoutDoor } from '../../src/recommended/aiDoors.js';
import { ensureFrameworkIdentityFile, FRAMEWORK_SHADOW_FILES } from '../../src/core/IdentityRenderer.js';
import { ANTIGRAVITY_CLI_FRAMEWORK } from '../../src/core/frameworkFacts.js';

const TUI = path.join(__dirname, '..', 'fixtures', 'antigravity-cli', 'tui');
const pane = (name: string): string => fs.readFileSync(path.join(TUI, name), 'utf8');

describe('PresenceProxy.detectSessionFinished reads the framework\'s own idle screen', () => {
  it('Antigravity idle panes count as finished', () => {
    for (const f of ['ready-fresh.txt', 'idle-after-turn.txt', 'idle-default-mode.txt', 'resumed.txt']) {
      expect(detectSessionFinished(pane(f), ANTIGRAVITY_CLI_FRAMEWORK), f).toBe(true);
    }
  });

  it('Antigravity busy, waiting-for-permission and half-typed panes do not', () => {
    for (const f of [
      'busy-generating.txt', 'busy-thinking-summary.txt', 'busy-running-command.txt',
      'permission-run-command.txt', 'permission-create-file.txt', 'trust-prompt.txt',
      'typed-not-submitted.txt', 'slash-menu.txt',
    ]) {
      expect(detectSessionFinished(pane(f), ANTIGRAVITY_CLI_FRAMEWORK), f).toBe(false);
    }
  });

  it('Claude Code and Codex keep their existing behaviour', () => {
    expect(detectSessionFinished('some output\n❯ \n', 'claude-code')).toBe(true);
    expect(detectSessionFinished('some output\n❯ \n')).toBe(true);
    expect(detectSessionFinished('⠋ Working (3s)\n', 'claude-code')).toBe(false);
    expect(detectSessionFinished('done\n› \n', 'codex-cli')).toBe(true);
  });

  it('only Antigravity declares an idle proof today', () => {
    const declaring = listActivitySignals().filter(({ signal }) => typeof signal.isPositivelyIdle === 'function').map(({ framework }) => framework);
    expect(declaring).toEqual([ANTIGRAVITY_CLI_FRAMEWORK]);
    expect(getActivitySignal('claude-code').isPositivelyIdle).toBeUndefined();
  });
});

describe('doctorSessionRefusal: the lifeline\'s Claude doctor', () => {
  it('runs when Claude is allowed', () => {
    expect(doctorSessionRefusal(undefined, undefined)).toBeNull();
    expect(doctorSessionRefusal('', [])).toBeNull();
    expect(doctorSessionRefusal(undefined, ['claude-code'])).toBeNull();
    expect(doctorSessionRefusal(undefined, [ANTIGRAVITY_CLI_FRAMEWORK, 'claude-code'])).toBeNull();
  });

  it('runs for an agent whose resolved framework is Claude Code, whatever its list says', () => {
    expect(doctorSessionRefusal(undefined, ['gemini-cli'], 'claude-code')).toBeNull();
    expect(doctorSessionRefusal(undefined, [ANTIGRAVITY_CLI_FRAMEWORK], ANTIGRAVITY_CLI_FRAMEWORK)).toMatch(/runs on Claude Code/);
  });

  it('is refused for an agent whose settings leave Claude off', () => {
    for (const list of [[ANTIGRAVITY_CLI_FRAMEWORK], ['codex-cli'], ['gemini-cli', 'pi-cli'], ['grok-build']]) {
      const why = doctorSessionRefusal(undefined, list);
      expect(why, list.join(',')).toMatch(/runs on Claude Code/);
      expect(why).toContain(list[0]);
    }
  });

  it('keeps the original Codex env refusal word for word', () => {
    for (const env of ['codex-cli', 'codex', ' CODEX-CLI ']) {
      expect(doctorSessionRefusal(env, undefined)).toBe(
        '[Lifeline] Doctor session is not supported under codex-cli (v1.0.0). '
        + 'Recovery will fall back to circuit-breaker reset without diagnostic spawn. '
        + 'Cross-port to Codex is tracked as a Phase 6+ residual.',
      );
    }
  });
});

describe('ThreadResumeMap transcript check', () => {
  class Probe extends ThreadResumeMap {
    exists(uuid: string, framework?: string): boolean { return this.jsonlExists(uuid, framework); }
  }
  let dir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-parity-trm-'));
    probes.codex = 0;
    probes.gemini = 0;
  });
  afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test-cleanup' }));

  it('a thread on a framework with no probe here answers at once, walking no other layout', () => {
    const map = new Probe(dir, dir);
    for (const fw of [ANTIGRAVITY_CLI_FRAMEWORK, 'pi-cli', 'grok-build']) {
      expect(map.exists('11111111-2222-3333-4444-555555555555', fw), fw).toBe(false);
    }
    expect(probes).toEqual({ codex: 0, gemini: 0 });
  });

  it('an unknown framework still tries every layout, and Codex and Gemini still probe their own', () => {
    const map = new Probe(dir, dir);
    map.exists('11111111-2222-3333-4444-555555555555', undefined);
    expect(probes).toEqual({ codex: 1, gemini: 1 });
    map.exists('11111111-2222-3333-4444-555555555555', 'codex-cli');
    map.exists('11111111-2222-3333-4444-555555555555', 'gemini-cli');
    expect(probes).toEqual({ codex: 2, gemini: 2 });
  });
});

describe('mainDoor for an agent whose main framework is not a door', () => {
  it('existing shapes are unchanged', () => {
    expect(mainDoor([])).toBe('claude-code');
    expect(mainDoor(['claude-code', 'codex-cli'])).toBe('claude-code');
    expect(mainDoor(['codex-cli'])).toBe('codex-cli');
  });

  it('an Antigravity-primary agent has no main door, so both doors are second-door candidates', () => {
    const enabled = [ANTIGRAVITY_CLI_FRAMEWORK, 'claude-code'];
    expect(mainDoor(enabled)).toBeNull();
    expect(secondDoorCandidates(enabled)).toEqual(['claude-code', 'codex-cli']);
    expect(withoutDoor(enabled, 'claude-code')).toEqual([ANTIGRAVITY_CLI_FRAMEWORK]);
  });
});

describe('Antigravity instruction file', () => {
  let dir: string;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-parity-id-')); });
  afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test-cleanup' }));

  it('maps to AGENTS.md', () => {
    expect(FRAMEWORK_SHADOW_FILES[ANTIGRAVITY_CLI_FRAMEWORK]).toBe('AGENTS.md');
  });

  it('an Antigravity-only agent\'s spawn ensures AGENTS.md with the relay appendix', () => {
    fs.mkdirSync(path.join(dir, '.instar'));
    fs.writeFileSync(path.join(dir, '.instar', 'AGENT.md'), '# Agent\n\nI am a test agent.\n');
    const written = ensureFrameworkIdentityFile(dir, ANTIGRAVITY_CLI_FRAMEWORK, {
      stateDir: path.join(dir, '.instar'),
      appendTelegramRelayBlock: true,
      enabledFrameworks: [ANTIGRAVITY_CLI_FRAMEWORK],
    });
    expect(written).toBe(path.join(dir, 'AGENTS.md'));
    const text = fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8');
    expect(text).toContain('I am a test agent.');
    expect(text).toContain(ANTIGRAVITY_CLI_FRAMEWORK);
    expect(text).toMatch(/telegram-reply/i);
  });
});
