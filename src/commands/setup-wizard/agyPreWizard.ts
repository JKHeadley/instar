/**
 * The Antigravity-only pre-wizard step (round-8 D78), run by `instar setup` in
 * TypeScript BEFORE the setup wizard launches on an Antigravity-only machine.
 *
 * Order (each step must pass before the next; the tests pin it):
 *   1. §3.4 signature check of the agy binary (codesign, Google's TeamIdentifier
 *      and Developer ID authority), THEN removal of the macOS quarantine flag.
 *      A failed check stops setup: an unsigned binary is never launched.
 *   2. Register the agent's Google browser profile and have the person sign in
 *      to Google ONCE in it (the one physical step; they are at this console).
 *   3. Sign in account slot 1 — BOTH homes (`tools/` for sessions and jobs,
 *      `toolless/` for reviews) — under a PROVISIONAL agent id, through the §3.3
 *      hand-off (runAgyCliSignIn: agy's own browser sign-in, driven in that
 *      profile; the one-time code is typed into the pane, never logged).
 *   4. Launch the wizard with HOME = slot 1's tools home. The person's own
 *      HOME is never used (agy-driver.ts).
 *   5. Round-9 D85: AFTER the wizard exits, setup.ts itself asks the one
 *      yes/no on the terminal and records it with a one-time token only it
 *      holds (captureInstallConsent). The wizard never records consent.
 *
 * P15: the sign-in steps check pages deterministically (tier0): exact hosts,
 * fixed patterns for the signed-in email and the one-time code; no model reads
 * a page here.
 *
 * agy's OAuth token is never read, copied or parsed (terms clause 6): sign-in
 * is checked by the token file's EXISTENCE only (agyHomeIsSignedIn).
 */
/*
 * RULE 3.1 RATIONALE (tmux capture-pane of agy's sign-in pane and JSON.parse of the browser helper's page text, during setup):
 * - Criticality: Minor: a wrong read stops or repeats a setup step; it never signs in a different account, because the identity oracle confirms the account afterwards.
 * - Frequency: setup-only (once per account slot).
 * - Stability: Unstable: agy's TUI and Google's sign-in pages are private surfaces.
 * - Fallback: the identity oracle re-checks the signed-in account; an unreadable page reads as empty text, which fails the step instead of passing it.
 * - Verdict: deterministic + captured-fixture tests; fails closed.
 */
import crypto from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { checkAgyBinarySignature } from '../../providers/adapters/antigravity-cli/admission.js';
import { resolveAgyHome, resolveAgySlotFolder, agyHomeIsSignedIn, type AgyHomePurpose } from '../../providers/adapters/antigravity-cli/config.js';
import { ensureAgySlotFolder } from '../../providers/adapters/antigravity-cli/slotFolder.js';
import { runAgyCliSignIn, type AgyCliSignInPorts, type AgyCodeOutcome } from '../../providers/adapters/antigravity-cli/signInHandOff.js';
import { guardChildStdin } from '../../core/pipeErrorGuard.js';

export type AgyPreWizardStep = 'signature' | 'quarantine' | 'google-profile' | 'slot-signin';

export interface AgyPreWizardPorts {
  checkSignature: (agyPath: string) => Promise<{ ok: true; realBinary: string } | { ok: false; detail: string }>;
  removeQuarantine: (realBinary: string) => Promise<{ ok: true } | { ok: false; detail: string }>;
  /** Register the agent's Google browser profile; the person signs in to Google once. */
  registerGoogleProfile: (provisionalAgentId: string) => Promise<{ ok: true; profileId: string; email: string } | { ok: false; detail: string }>;
  /** §3.3 sign-in of one home of slot 1 as the recorded Google account. */
  signInHome: (input: { provisionalAgentId: string; home: string; purpose: AgyHomePurpose; email: string; profileId: string }) => Promise<{ ok: true } | { ok: false; detail: string }>;
  homeFor: (provisionalAgentId: string, purpose: AgyHomePurpose) => string;
  log: (line: string) => void;
}

export type AgyPreWizardResult =
  | { ok: true; provisionalAgentId: string; toolsHome: string; reviewHome: string; googleAccount: string; profileId: string; steps: AgyPreWizardStep[] }
  | { ok: false; step: AgyPreWizardStep; message: string; steps: AgyPreWizardStep[] };

/** A provisional agent id until the wizard names the agent (adopted at first server start). */
export function provisionalAgentId(): string {
  return `setup-${crypto.randomBytes(6).toString('hex')}`;
}

export async function runAgyPreWizard(input: { agyPath: string; stateDir: string; provisionalAgentId?: string }, ports: AgyPreWizardPorts): Promise<AgyPreWizardResult> {
  const steps: AgyPreWizardStep[] = [];
  const stop = (step: AgyPreWizardStep, message: string): AgyPreWizardResult => ({ ok: false, step, message, steps });
  const agentId = input.provisionalAgentId ?? provisionalAgentId();

  steps.push('signature');
  const sig = await ports.checkSignature(input.agyPath);
  if (!sig.ok) return stop('signature', `Antigravity on this machine did not pass Google's signature check (${sig.detail}), so setup will not run it. Reinstall Antigravity from Google and run setup again.`);

  steps.push('quarantine');
  const q = await ports.removeQuarantine(sig.realBinary);
  if (!q.ok) return stop('quarantine', `macOS is still holding Antigravity back as a downloaded app (${q.detail}). Open it once from Finder, then run setup again.`);

  steps.push('google-profile');
  const profile = await ports.registerGoogleProfile(agentId);
  if (!profile.ok) return stop('google-profile', `The Google sign-in did not finish (${profile.detail}). Run setup again to retry.`);

  steps.push('slot-signin');
  const toolsHome = ports.homeFor(agentId, 'work');
  const reviewHome = ports.homeFor(agentId, 'review');
  for (const [home, purpose] of [[toolsHome, 'work'], [reviewHome, 'review']] as const) {
    const r = await ports.signInHome({ provisionalAgentId: agentId, home, purpose, email: profile.email, profileId: profile.profileId });
    if (!r.ok) return stop('slot-signin', `Antigravity could not be signed in as ${profile.email} (${r.detail}). Run setup again to retry.`);
  }

  ports.log(`  Antigravity is signed in as ${profile.email}. Starting the setup conversation.`);
  return { ok: true, provisionalAgentId: agentId, toolsHome, reviewHome, googleAccount: profile.email, profileId: profile.profileId, steps };
}

// ── production ports ──────────────────────────────────────────────────────────

type Exec = (file: string, args: string[], timeoutMs?: number) => Promise<{ code: number; stdout: string; stderr: string }>;
const defaultExec: Exec = (file, args, timeoutMs = 60_000) => new Promise((resolve) => {
  execFile(file, args, { timeout: timeoutMs, maxBuffer: 2 * 1024 * 1024 }, (err, stdout, stderr) => {
    const code = err ? (typeof (err as { code?: unknown }).code === 'number' ? (err as { code: number }).code : 1) : 0;
    resolve({ code, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') });
  });
});
const sleep = (ms: number) => new Promise<void>((r) => { const t = setTimeout(r, ms); t.unref?.(); });

/** The profile id the pre-wizard registers (the registry's id rule: lowercase, digits, dashes). */
export function provisionalGoogleProfileId(agentId: string): string {
  return `google-${agentId}`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 64);
}

/**
 * The profile's user-data folder: inside the agent home's playwright-profiles
 * folder, where the normal-Chrome scripts' jail allows it and where the
 * registry entry adopts it at the server's first start.
 */
export function provisionalGoogleProfileDir(stateDir: string, profileId: string): string {
  return path.join(stateDir, 'state', 'playwright-profiles', profileId);
}

export function makeAgyPreWizardPorts(deps: {
  instarRoot: string;
  agyPath: string;
  /** The agent's `.instar` folder (the scripts' AGENT_HOME is its parent). */
  stateDir: string;
  exec?: Exec;
  /** Wait for the person to press Enter at the console. */
  waitForEnter: (prompt: string) => Promise<void>;
  log?: (line: string) => void;
}): AgyPreWizardPorts {
  const exec = deps.exec ?? defaultExec;
  const log = deps.log ?? ((l: string) => console.log(l));
  // The normal-Chrome scripts, installed where init installs them (their jail is this agent home).
  const browserDir = path.join(deps.stateDir, 'scripts', 'browser');
  const installBrowserScripts = (): void => {
    if (fs.existsSync(path.join(browserDir, 'chrome-js.sh'))) return;
    const src = [path.join(deps.instarRoot, 'dist', 'templates', 'scripts', 'browser'), path.join(deps.instarRoot, 'src', 'templates', 'scripts', 'browser')].find((d) => fs.existsSync(d));
    if (!src) throw new Error('the browser helper scripts are missing from this install');
    fs.mkdirSync(browserDir, { recursive: true, mode: 0o700 });
    for (const f of fs.readdirSync(src)) if (f.endsWith('.sh')) { fs.copyFileSync(path.join(src, f), path.join(browserDir, f)); fs.chmodSync(path.join(browserDir, f), 0o755); }
  };
  const openInProfile = (userDataDir: string, url: string) => exec('/usr/bin/open', ['-na', 'Google Chrome', '--args', `--user-data-dir=${userDataDir}`, url], 20_000);
  const readPage = async (profileId: string, origin: string, timeoutMs = 20_000): Promise<string> => {
    const r = await exec(path.join(browserDir, 'chrome-js.sh'), [profileId, '--read-page', origin, '0'], timeoutMs);
    if (r.code !== 0) return '';
    try { const p = JSON.parse(r.stdout.trim()) as { text?: unknown }; return typeof p.text === 'string' ? p.text : ''; } catch { return ''; } // @silent-fallback-ok — unread page = retry
  };
  const runPageJs = async (profileId: string, js: string, origin: string, timeoutMs: number): Promise<string> => {
    const r = await exec(path.join(browserDir, 'chrome-js.sh'), [profileId, js, origin], timeoutMs);
    return r.code === 0 ? r.stdout.trim() : '';
  };

  return {
    checkSignature: async (agyPath) => {
      const r = await checkAgyBinarySignature(agyPath);
      return r.ok ? { ok: true, realBinary: r.realBinary } : { ok: false, detail: r.detail };
    },
    removeQuarantine: async (realBinary) => {
      const r = await exec('/usr/bin/xattr', ['-d', 'com.apple.quarantine', realBinary], 10_000);
      if (r.code === 0 || /No such xattr/i.test(r.stderr)) return { ok: true };
      return { ok: false, detail: (r.stderr || r.stdout).trim().slice(0, 160) };
    },
    registerGoogleProfile: async (agentId) => {
      const profileId = provisionalGoogleProfileId(agentId);
      const dir = provisionalGoogleProfileDir(deps.stateDir, profileId);
      try { installBrowserScripts(); } catch (err) { return { ok: false, detail: err instanceof Error ? err.message : String(err) }; }
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      const open = await openInProfile(dir, 'https://accounts.google.com/');
      if (open.code !== 0) return { ok: false, detail: 'Chrome could not be opened' };
      await deps.waitForEnter('  A Chrome window opened. Sign in to your Google account there once, then press Enter here.');
      await openInProfile(dir, 'https://myaccount.google.com/');
      for (let i = 0; i < 10; i++) {
        await sleep(2_000);
        const m = (await readPage(profileId, 'https://myaccount.google.com')).match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
        if (m) return { ok: true, profileId, email: m[0].toLowerCase() };
      }
      return { ok: false, detail: 'the signed-in Google account could not be read' };
    },
    signInHome: async ({ provisionalAgentId: agentId, home, email, profileId }) => {
      ensureAgySlotFolder(resolveAgySlotFolder(agentId, 1));
      fs.mkdirSync(home, { recursive: true, mode: 0o700 });
      const profileDir = provisionalGoogleProfileDir(deps.stateDir, profileId);
      const tmux = (args: string[]) => exec('tmux', args, 15_000);
      const ports: AgyCliSignInPorts = {
        startPane: async (name, argv, env, cwd) => {
          const envArgs = Object.entries(env).flatMap(([k, v]) => (v === undefined ? [] : ['-e', `${k}=${v}`]));
          const r = await tmux(['new-session', '-d', '-s', name, '-c', cwd, ...envArgs, ...argv]);
          if (r.code !== 0) throw new Error('the sign-in pane did not start');
        },
        capture: async (name) => (await tmux(['capture-pane', '-p', '-J', '-t', `=${name}:`])).stdout,
        // P11: the one-time code goes in through `tmux load-buffer -` on STDIN (never argv,
        // so it never shows in a process list), is pasted, and the buffer is deleted.
        typeSecret: async (name, text) => {
          await new Promise<void>((resolve, reject) => {
            const child = spawn('tmux', ['load-buffer', '-b', `${name}-code`, '-'], { stdio: ['pipe', 'ignore', 'ignore'] });
            child.on('error', reject);
            child.on('close', (code) => (code === 0 ? resolve() : reject(new Error('the code could not be passed to the sign-in pane'))));
            guardChildStdin(child.stdin, 'agy sign-in code buffer');
            child.stdin.end(text);
          });
          await tmux(['paste-buffer', '-d', '-b', `${name}-code`, '-t', `=${name}:`]);
          await tmux(['send-keys', '-t', `=${name}:`, 'Enter']);
        },
        pressEnter: async (name) => { await tmux(['send-keys', '-t', `=${name}:`, 'Enter']); },
        clearAndKill: async (name) => { await tmux(['clear-history', '-t', `=${name}:`]); await tmux(['kill-session', '-t', `=${name}`]); },
        obtainCode: async ({ url, email: codeEmail }): Promise<AgyCodeOutcome> => {
          const { obtainAgyCodeViaChrome } = await import('../../providers/adapters/antigravity-cli/googleCodeFlow.js');
          return obtainAgyCodeViaChrome({
            open: async (u, ms) => { await exec('/usr/bin/open', ['-na', 'Google Chrome', '--args', `--user-data-dir=${profileDir}`, u], ms); },
            readPage: (origin, ms) => readPage(profileId, origin, ms),
            runJs: (js, origin, ms) => runPageJs(profileId, js, origin, ms),
            sleep,
            now: () => performance.now(),
          }, { url, email: codeEmail, physicalAction: 'Finish the Google sign-in in the Chrome window that opened (for example a phone prompt), then run setup again.' });
        },
        verifyIdentity: async (h, expected) => {
          const { verifyAgyHomeIdentity } = await import('../../providers/adapters/antigravity-cli/policy.js');
          return (await verifyAgyHomeIdentity(deps.agyPath, h, expected)).verdict;
        },
        isSignedIn: (h) => agyHomeIsSignedIn(h),
        raiseOwnerItem: (item) => log(`  ${item.action}${item.url ? ` ${item.url}` : ''}`),
        repair: (item) => log(`  Antigravity sign-in did not finish for ${item.accountId}.`),
        log: () => undefined,
      };
      const r = await runAgyCliSignIn({ bin: deps.agyPath, home, accountId: `${agentId}-slot1-${profileId}`.slice(0, 64), recordedEmail: email, cwd: home, ports });
      return r.ok ? { ok: true } : { ok: false, detail: r.detail };
    },
    homeFor: (agentId, purpose) => resolveAgyHome(agentId, 1, purpose),
    log,
  };
}
