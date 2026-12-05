/**
 * agy setup-wizard driver: `instar setup` on an Antigravity-only machine runs
 * the setup-wizard skill inside one interactive agy session.
 */
import { describe, it, expect, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  agyWizardDriverAvailable,
  agyWizardPrompt,
  agyWizardSkillPath,
  buildAgyWizardLaunch,
  buildAgySecretSetupLaunch,
  runAgyWizard,
} from '../../src/commands/setup-wizard/agy-driver.js';
import { AGY_FORBIDDEN_ENV_VARS } from '../../src/providers/adapters/antigravity-cli/policy.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const id = (p: string) => p;

describe('agy setup-wizard driver', () => {
  it('launch: interactive (never -p print mode), skips per-tool prompts, trusts only the Instar root, initial prompt attached', () => {
    const l = buildAgyWizardLaunch({ agyPath: '/opt/homebrew/bin/agy', cwd: '/instar', prompt: '-starts with a dash', home: '/h', baseEnv: { PATH: '/bin' }, realpath: id });
    expect(l.bin).toBe('/opt/homebrew/bin/agy');
    expect(l.cwd).toBe('/instar');
    expect(l.args).toContain('--dangerously-skip-permissions');
    expect(l.args).toContain('--settings');
    expect(JSON.parse(l.args[l.args.indexOf('--settings') + 1])).toEqual({ trustedWorkspaces: ['/instar'], useG1Credits: false });
    expect(l.args[l.args.length - 1]).toBe('--prompt-interactive=-starts with a dash');
    expect(l.args).not.toContain('-p');
    expect(l.args.join(' ')).not.toMatch(/--mode plan|--sandbox|--continue|\s-c(\s|$)/);
  });

  it('env: every billing variable REMOVED, HOME pinned, auto-update off, no Claude marker', () => {
    const base: NodeJS.ProcessEnv = { PATH: '/bin', CLAUDECODE: '1' };
    for (const k of AGY_FORBIDDEN_ENV_VARS) base[k] = 'secret';
    const l = buildAgyWizardLaunch({ agyPath: '/a', cwd: '/i', prompt: 'p', home: '/h', baseEnv: base, realpath: id });
    for (const k of AGY_FORBIDDEN_ENV_VARS) expect(k in l.env).toBe(false);
    expect(l.env.HOME).toBe('/h');
    expect(l.env.AGY_CLI_DISABLE_AUTO_UPDATE).toBe('true');
    expect('CLAUDECODE' in l.env).toBe(false);
    expect(base.GEMINI_API_KEY).toBe('secret'); // the caller's env is never mutated
  });

  it('env: a sign-in/probe child carries no INSTAR_* variable (D74), by value', () => {
    const l = buildAgyWizardLaunch({ agyPath: '/a', cwd: '/i', prompt: 'p', home: '/h', baseEnv: { PATH: '/bin', INSTAR_AUTH_TOKEN: 'wizard-token-value' }, realpath: id });
    expect(Object.keys(l.env).some((k) => k.startsWith('INSTAR_'))).toBe(false);
    expect(Object.values(l.env)).not.toContain('wizard-token-value');
  });

  it('prompt names the skill file and carries the setup context', () => {
    const p = agyWizardPrompt('/instar/.claude/skills/setup-wizard/SKILL.md', 'The project to set up is at: /proj.');
    expect(p).toContain('/instar/.claude/skills/setup-wizard/SKILL.md');
    expect(p).toContain('The project to set up is at: /proj.');
  });

  it('availability: needs the binary AND the shipped skill file', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-wizard-'));
    try {
      expect(agyWizardDriverAvailable('/opt/homebrew/bin/agy', root)).toBe(false);
      fs.mkdirSync(path.dirname(agyWizardSkillPath(root)), { recursive: true });
      fs.writeFileSync(agyWizardSkillPath(root), '# wizard');
      expect(agyWizardDriverAvailable('/opt/homebrew/bin/agy', root)).toBe(true);
      expect(agyWizardDriverAvailable(null, root)).toBe(false);
    } finally {
      SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/agy-setup-wizard-driver.test.ts' });
    }
  });

  it('runAgyWizard spawns one interactive session in the Instar root and resolves when it closes', async () => {
    const handlers: Record<string, () => void> = {};
    const spawnImpl = vi.fn((_bin: string, _args: string[], _opts: unknown) => ({
      on: (ev: 'close' | 'error', cb: () => void) => { handlers[ev] = cb; },
    }));
    const done = runAgyWizard({ agyPath: '/a', instarRoot: os.tmpdir(), wizardContext: 'ctx', home: '/slot/tools', spawnImpl });
    await Promise.resolve();
    expect(spawnImpl).toHaveBeenCalledTimes(1);
    const [bin, args, opts] = spawnImpl.mock.calls[0];
    expect(bin).toBe('/a');
    expect(args[args.length - 1]).toMatch(/^--prompt-interactive=Read the file .*setup-wizard.*SKILL\.md.*ctx$/s);
    expect(opts).toMatchObject({ cwd: os.tmpdir(), stdio: 'inherit' });
    handlers.close();
    await expect(done).resolves.toBeUndefined();
  });

  it('secret-setup micro-session reads the secret-setup skill', () => {
    const l = buildAgySecretSetupLaunch('/a', os.tmpdir(), '/slot/tools');
    expect(l.args[l.args.length - 1]).toContain(path.join('.claude', 'skills', 'secret-setup', 'SKILL.md'));
  });

  it('setup.ts dispatches agy to the driver and prints the agy-only line only when the driver cannot run', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/commands/setup.ts'), 'utf8');
    expect(src).toContain("await import('./setup-wizard/agy-driver.js')");
    expect(src).toContain('if (agyOnlyMachine && !agyDriverAvailable) {');
    expect(src).toContain('agyOnlyMachine && agyDriverAvailable ? ANTIGRAVITY_CLI_FRAMEWORK');
  });
});
