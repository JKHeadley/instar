/**
 * Round-8 D78 — the Antigravity pre-wizard step runs in order, before the
 * wizard: signature check → quarantine removal → Google profile (one sign-in)
 * → slot 1 signed in (tools AND toolless homes) under a provisional agent id →
 * install-console binding → the wizard in slot 1's tools home. A failed step
 * stops everything after it. The agy driver never uses the person's own HOME.
 */
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runAgyPreWizard, provisionalAgentId, provisionalGoogleProfileId, type AgyPreWizardPorts } from '../../src/commands/setup-wizard/agyPreWizard.js';
import { buildAgyWizardLaunch } from '../../src/commands/setup-wizard/agy-driver.js';

function ports(fail?: Partial<Record<'signature' | 'quarantine' | 'profile' | 'work' | 'review', string>>) {
  const order: string[] = [];
  const p: AgyPreWizardPorts = {
    checkSignature: vi.fn(async () => { order.push('signature'); return fail?.signature ? { ok: false as const, detail: fail.signature } : { ok: true as const, realBinary: '/real/agy' }; }),
    removeQuarantine: vi.fn(async (bin: string) => { order.push(`quarantine:${bin}`); return fail?.quarantine ? { ok: false as const, detail: fail.quarantine } : { ok: true as const }; }),
    registerGoogleProfile: vi.fn(async (id: string) => { order.push(`profile:${id}`); return fail?.profile ? { ok: false as const, detail: fail.profile } : { ok: true as const, profileId: `google-${id}`, email: 'owner@example.com' }; }),
    signInHome: vi.fn(async (i) => { order.push(`signin:${i.purpose}:${i.email}`); const f = fail?.[i.purpose === 'work' ? 'work' : 'review']; return f ? { ok: false as const, detail: f } : { ok: true as const }; }),
    homeFor: (id, purpose) => `/accounts/${id}/antigravity-cli-1/${purpose === 'work' ? 'tools' : 'toolless'}`,
    log: () => undefined,
  };
  return { p, order };
}

const stateDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pre-'));

describe('D78 — pre-wizard ordering', () => {
  it('runs every step in order and hands the wizard slot 1\'s tools home', async () => {
    const { p, order } = ports();
    const dir = stateDir();
    const r = await runAgyPreWizard({ agyPath: '/opt/homebrew/bin/agy', stateDir: dir, provisionalAgentId: 'setup-abc' }, p);
    expect(order).toEqual(['signature', 'quarantine:/real/agy', 'profile:setup-abc', 'signin:work:owner@example.com', 'signin:review:owner@example.com']);
    expect(r).toMatchObject({ ok: true, toolsHome: '/accounts/setup-abc/antigravity-cli-1/tools', reviewHome: '/accounts/setup-abc/antigravity-cli-1/toolless', googleAccount: 'owner@example.com' });
    // D85: no consent is bound before the wizard; setup captures it after the wizard exits.
    expect(fs.existsSync(path.join(dir, 'state', 'agy-install-console.json'))).toBe(false);
  });

  const stops: Array<[Parameters<typeof ports>[0], string, number]> = [
    [{ signature: 'unexpected TeamIdentifier' }, 'signature', 1],
    [{ quarantine: 'denied' }, 'quarantine', 2],
    [{ profile: 'closed' }, 'google-profile', 3],
    [{ work: 'no-url' }, 'slot-signin', 4],
    [{ review: 'identity' }, 'slot-signin', 5],
  ];
  for (const [fail, step, ran] of stops) {
    it(`a failed ${step} step stops everything after it`, async () => {
      const { p, order } = ports(fail);
      const r = await runAgyPreWizard({ agyPath: '/a', stateDir: stateDir() }, p);
      expect(r).toMatchObject({ ok: false, step });
      expect(order).toHaveLength(ran);
      if (!r.ok) expect(r.message).not.toMatch(/`|config\.json|npm /);
    });
  }

  it('the provisional id and profile id follow the registry\'s id rule', () => {
    const id = provisionalAgentId();
    expect(id).toMatch(/^setup-[0-9a-f]{12}$/);
    expect(provisionalGoogleProfileId(id)).toMatch(/^[a-z0-9-]{1,64}$/);
  });
});

describe('D78 — the wizard never runs in the person\'s own home', () => {
  it('a launch without a slot home, or with the person\'s HOME, is refused', () => {
    expect(() => buildAgyWizardLaunch({ agyPath: '/a', cwd: '/i', prompt: 'p', home: '' })).toThrow(/own account home/);
    expect(() => buildAgyWizardLaunch({ agyPath: '/a', cwd: '/i', prompt: 'p', home: os.homedir() })).toThrow(/own account home/);
    const l = buildAgyWizardLaunch({ agyPath: '/a', cwd: '/i', prompt: 'p', home: '/accounts/x/antigravity-cli-1/tools', realpath: (x) => x });
    expect(l.env.HOME).toBe('/accounts/x/antigravity-cli-1/tools');
  });

  it('setup.ts runs the pre-wizard before the secret gate and the wizard, and passes the slot home to both', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/commands/setup.ts'), 'utf8');
    const pre = src.indexOf('await runAgyPreWizardStep(binaryPath, projectDir, instarRoot)');
    const secret = src.indexOf('await ensureSecretBackend(binaryPath, framework, instarRoot, agySlotHome)');
    const wizard = src.indexOf('home: agySlotHome!');
    const consent = src.indexOf('await captureAgyInstallConsent(projectDir, agyGoogleAccount)');
    expect(pre).toBeGreaterThan(0);
    expect(secret).toBeGreaterThan(pre);
    expect(wizard).toBeGreaterThan(secret);
    expect(consent).toBeGreaterThan(wizard); // D85: consent after the wizard exits, by setup itself
    const handover = src.indexOf('await handOverAgySlotAfterWizard(projectDir, agyProvisionalId, undefined, { agyPath: binaryPath, googleAccount: agyGoogleAccount })');
    expect(handover).toBeGreaterThan(consent); // D87: the slot moves to the named agent before the first boot
    expect(src).toContain('buildAgySecretSetupLaunch(binaryPath, instarRoot, agySlotHome)');
  });

  it('the sign-in code reaches the pane through stdin (load-buffer), never argv', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/commands/setup-wizard/agyPreWizard.ts'), 'utf8');
    expect(src).toMatch(/'load-buffer', '-b', [^\n]*'-'\]/);
    expect(src).not.toMatch(/send-keys[^\n]*'-l', text/);
  });
});

describe('D85 — setup captures the install-time consent on the terminal', () => {
  it('captureAgyInstallConsent asks the exact wording; a yes writes only the consent (no answer file, no key work)', async () => {
    const { captureAgyInstallConsent } = await import('../../src/commands/setup.js');
    const { AGY_ONLY_ASK_APPROVE } = await import('../../src/providers/adapters/antigravity-cli/internalProviderRoutes.js');
    const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-consent-'));
    const ask = vi.fn(async () => 'yes' as const);
    const writeConsent = vi.fn();
    expect(await captureAgyInstallConsent(projectDir, 'owner@example.com', ask, writeConsent)).toBe('yes');
    expect(ask).toHaveBeenCalledWith(AGY_ONLY_ASK_APPROVE);
    expect(writeConsent).toHaveBeenCalledWith(expect.objectContaining({ principal: expect.stringMatching(/^install-console:/) }));
    expect(fs.existsSync(path.join(projectDir, '.instar', 'state', 'agy-internal-key-wizard-answer.json'))).toBe(false);
  });

  it('D112: setup never creates the AI Studio key; key creation is left to the first server boot', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/commands/setup.ts'), 'utf8');
    expect(src).not.toMatch(/AiStudioTierVerifier|createFreshProject|aiStudioTierReader|gemini_api_key_internal'/);
    const pre = fs.readFileSync(path.join(process.cwd(), 'src/commands/setup-wizard/agyPreWizard.ts'), 'utf8');
    expect(pre).not.toMatch(/aistudio\.google\.com|AiStudioTierVerifier|createFreshProject/);
  });

  it('P19: the typeahead flush drops buffered keystrokes before the question (and is a no-op without a terminal)', async () => {
    const { flushTerminalTypeahead } = await import('../../src/commands/setup.js');
    const { PassThrough } = await import('node:stream');
    const notTty = new PassThrough() as unknown as NodeJS.ReadStream;
    expect(await flushTerminalTypeahead(notTty, 1)).toBe(0);
    const tty = new PassThrough() as unknown as NodeJS.ReadStream & { isTTY: boolean; setRawMode: (b: boolean) => void; isRaw: boolean };
    tty.isTTY = true; tty.isRaw = false;
    const modes: boolean[] = [];
    tty.setRawMode = (b: boolean) => { modes.push(b); tty.isRaw = b; };
    (tty as unknown as PassThrough).write('yes\n');
    expect(await flushTerminalTypeahead(tty, 20)).toBe(4);
    expect(modes).toEqual([true, false]); // raw while draining, restored after
  });

  it('P17: a decline says in one line that quick checks stay on simple rules', async () => {
    const { captureAgyInstallConsent } = await import('../../src/commands/setup.js');
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    try {
      await captureAgyInstallConsent(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-consent-')), null, async () => 'no', vi.fn());
      const lines = logSpy.mock.calls.map((c) => String(c[0]));
      expect(lines.filter((l) => /quick checks stay on simple built-in rules/.test(l))).toHaveLength(1);
    } finally { logSpy.mockRestore(); }
  });
});

describe('D87 — setup hands the provisional slot to the named agent', () => {
  it('reads the agent name from config.json and updates an existing pool row in place', async () => {
    const { handOverAgySlotAfterWizard } = await import('../../src/commands/setup.js');
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-ho-'));
    const projectDir = path.join(base, 'proj');
    const accountsRoot = path.join(base, 'accounts');
    const prov = 'setup-0123456789ab';
    const from = path.join(accountsRoot, prov, 'antigravity-cli-1');
    fs.mkdirSync(path.join(from, 'tools'), { recursive: true });
    fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
    fs.writeFileSync(path.join(projectDir, '.instar', 'config.json'), JSON.stringify({ projectName: 'luna' }));
    fs.writeFileSync(path.join(projectDir, '.instar', 'subscription-pool.json'), JSON.stringify({ accounts: [{ id: 'agy-1', configHome: path.join(from, 'tools') }] }));
    const r = await handOverAgySlotAfterWizard(projectDir, prov, { accountsRoot, ensureExcluded: async () => ({ state: 'excluded' }) });
    const to = path.join(accountsRoot, 'luna', 'antigravity-cli-1');
    expect(r).toMatchObject({ ok: true, slotDir: to });
    const pool = JSON.parse(fs.readFileSync(path.join(projectDir, '.instar', 'subscription-pool.json'), 'utf8'));
    expect(pool.accounts[0].configHome).toBe(path.join(to, 'tools'));
  });
});
