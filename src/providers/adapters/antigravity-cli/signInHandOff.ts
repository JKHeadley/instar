/**
 * Signed-out usage page → the existing sign-in procedure (antigravity-ai-pro-lane §6.2 (b)).
 *
 * When the quota reader finds an account's "Models & Usage" page signed out, the Google
 * session in that account's own browser profile has expired. Instar already has ONE
 * procedure for that: the `/subscription-signin` skill (section 3, "Signing in by hand
 * (the agent at the machine)"): open the account's own profile in a NORMAL Chrome, sign in
 * to Google with the vaulted password + authenticator code, hand a Google risk check to the
 * operator once. This module starts a short helper session that follows that skill for the
 * one profile, then asks the reader for a fresh reading. It never touches agy's own sign-in
 * (`<slot>/toolless`): that is a separate CLI credential and is never read (Google terms
 * clause 6). One helper per profile at a time; the reader adds the 1 h … 24 h backoff.
 */
/*
 * RULE 3.1 RATIONALE (tmux capture-pane of the sign-in helper session's pane):
 * - Criticality: Minor: a wrong read ends or retries a re-sign-in attempt.
 * - Frequency: only when an account's usage page is found signed out, with a 1 h to 24 h backoff.
 * - Stability: Unstable: Claude Code's TUI and Google's pages are private surfaces.
 * - Fallback: the quota reader takes a fresh reading afterwards, and only that reading counts.
 * - Verdict: deterministic; the follow-up reading is the authority.
 */

import { execFile as _execFile } from 'node:child_process';
import { agyEnvAllowlist, agyIsolatedExecLine, filterAgyEnv } from './transport/agyEnvIsolation.js';
import { guardChildStdin } from '../../../core/pipeErrorGuard.js';

export const AGY_SIGNIN_HELPER_PREFIX = 'agy-signin-';
export const AGY_SIGNIN_HELPER_MAX_MINUTES = 20;

export interface AgySignInHandOffInput {
  accountId: string;
  email: string;
  profileId: string;
}

export interface AgySignInHandOffPorts {
  /** Start a helper session; resolves to its tmux session name. Throws when refused (capacity). */
  spawn: (input: { name: string; prompt: string; maxDurationMinutes: number }) => Promise<string>;
  /** Names of the sessions running now. */
  runningSessionNames: () => string[];
  /** This agent server's port, for the helper's closing read request. */
  serverPort: number;
  usageUrl: string;
  logger?: { log: (m: string) => void; warn: (m: string) => void };
}

/** Helper session name for one profile (stable, so a second hand-off finds the first). */
export function agySignInHelperName(profileId: string): string {
  const slug = profileId.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'profile';
  return `${AGY_SIGNIN_HELPER_PREFIX}${slug}`;
}

/** The helper's brief: the standard procedure, scoped to one profile, with the holds stated. */
export function buildAgySignInPrompt(input: AgySignInHandOffInput, usageUrl: string, serverPort: number): string {
  return [
    `Run /subscription-signin for ONE Google browser profile whose web sign-in has expired.`,
    ``,
    `- Account: ${input.email} (Instar pool account ${input.accountId}, an Antigravity account).`,
    `- Browser profile: "${input.profileId}" in the Playwright profile registry (GET /playwright-profiles/${encodeURIComponent(input.profileId)} on this agent's server for its folder).`,
    `- Signed-out page: ${usageUrl}`,
    ``,
    `Follow section 3 ("Signing in by hand"): open that profile in a NORMAL Chrome (never a remote-controlled one), open the page above, sign in to Google as ${input.email} only, with the vaulted password and authenticator code. If Google asks for a phone tap, SMS or "verify it's you", stop and report it once; do not try another way around it.`,
    `Do NOT read, copy or open anything in the account's Antigravity CLI folder (its "toolless" home or any credential file in it). Only the browser profile is in scope.`,
    ``,
    `When the page shows "Models & Usage" for ${input.email}, close that Chrome and ask for a fresh reading:`,
    `curl -s -X POST -H "Authorization: Bearer $INSTAR_AUTH_TOKEN" http://localhost:${serverPort}/subscription-pool/antigravity/quota/read`,
    `Then end the session.`,
  ].join('\n');
}

/**
 * The reader's `handOffSignIn` hook. Resolves true when a helper is running for the profile
 * (started now or already running), false when it could not be started (the reader backs off).
 */
export function makeAgySignInHandOff(ports: AgySignInHandOffPorts): (input: AgySignInHandOffInput) => Promise<boolean> {
  return async (input) => {
    const name = agySignInHelperName(input.profileId);
    if (ports.runningSessionNames().includes(name)) return true;
    try {
      await ports.spawn({
        name,
        prompt: buildAgySignInPrompt(input, ports.usageUrl, ports.serverPort),
        maxDurationMinutes: AGY_SIGNIN_HELPER_MAX_MINUTES,
      });
      ports.logger?.log(`[antigravity-quota] ${input.accountId}: usage page signed out; sign-in helper ${name} started`);
      return true;
    } catch (err) {
      ports.logger?.warn(`[antigravity-quota] ${input.accountId}: sign-in helper not started (${err instanceof Error ? err.message : String(err)})`);
      return false;
    }
  };
}

// ════════════════════════════════════════════════════════════════════════════
// §3.3 — the agy CLI sign-in of one home (round-7 D52, D56, P7)
//
// A home that is missing its login, or was closed because a run's own log named
// another account, is signed in AGAIN as the account's RECORDED identity (D52):
//   1. a throwaway pane runs `agy` with HOME = that home (allowlisted env, D25);
//   2. agy prints its Google sign-in URL; the agent opens it in the account's OWN
//      browser profile (vaulted password + authenticator code, /subscription-signin)
//      and receives the one-time code; the code is typed into the pane — it is
//      never logged, never written to a file, never sent to a model transcript;
//   3. once agy writes its login (token file EXISTS — never read, T1), the pane's
//      history is CLEARED and the pane KILLED (P7), then agy's own identity line is
//      probed and must name the recorded account;
//   4. the owner hears only when a PHYSICAL step is needed (a phone tap, a passkey),
//      as one item with one action.
// ════════════════════════════════════════════════════════════════════════════

/** Remove anything sign-in-secret from text before it reaches a log or a transcript (P7). */
export function redactAgySignInText(text: string): string {
  return String(text ?? '')
    // Google one-time authorization codes (`4/0A…`) and any `code=` parameter.
    .replace(/\b4\/[0-9A-Za-z_-]{10,}/g, '[code]')
    .replace(/([?&#](?:code|state|code_challenge|nonce)=)[^&\s#]+/gi, '$1[redacted]')
    // Any long opaque token-looking run.
    .replace(/\b[0-9A-Za-z_-]{40,}\b/g, '[redacted]');
}

/**
 * The Google sign-in URL agy prints in its pane, or null. A URL the pane wrapped is joined
 * back: a following line continues it when it is URL characters only AND either carries URL
 * structure (`/ ? & = % : .`) or the line before it was a full-width wrap (the same length as
 * the line the URL started on). A short plain word after the URL (a prompt, `y`) is not URL.
 */
export function findAgySignInUrl(paneText: string): string | null {
  const lines = String(paneText ?? '').split(/\r?\n/).map((l) => l.replace(/[│]/g, '').trim());
  const START = /https:\/\/[^\s"'<>]*/;
  const GOOGLE = /^https:\/\/accounts\.google\.com\//;
  const URL_ONLY = /^[^\s"'<>]+$/;
  const STRUCTURE = /[/?&=%:.]/;
  for (let i = 0; i < lines.length; i++) {
    const m = START.exec(lines[i]);
    if (!m) continue;
    let url = m[0];
    // Only a URL that runs to the end of its line can continue on the next.
    if (m.index + m[0].length === lines[i].length) {
      const width = lines[i].length;
      let prevLen = width;
      for (let j = i + 1; j < lines.length; j++) {
        const next = lines[j];
        if (!next || !URL_ONLY.test(next)) break;
        if (!STRUCTURE.test(next) && prevLen !== width) break;
        url += next;
        prevLen = next.length;
        if (next.length < width) break; // a short line is the wrap's last piece
      }
    }
    if (GOOGLE.test(url)) return url;
  }
  return null;
}

export type AgyCodeOutcome =
  | { kind: 'code'; code: string }
  /** A step only the person can do (phone tap, passkey, CAPTCHA): one plain action. */
  | { kind: 'physical-step'; action: string; url?: string }
  | { kind: 'failed'; detail: string };

/**
 * agy's first-run LOGIN-METHOD MENU (seen live on agy 1.5.21, 2026-12-02): in a home that
 * is not signed in, agy shows "Select login method:" with "1. Google OAuth" and
 * "2. Use a Google Cloud project", and prints no sign-in link until a method is chosen.
 * Deterministic (P15 tier0): fixed patterns only. 'google-oauth-selected' only when there is
 * exactly ONE menu block (one header, directly followed by its numbered option rows), the block
 * is EXACTLY the observed two rows in order ("> 1. Google OAuth" highlighted, then an
 * unhighlighted "2. Use a Google Cloud project"), and no highlighted numbered row appears
 * outside the block. Anything else is 'other-selected' (fail closed: the
 * Cloud-project route is never chosen); no menu header = null.
 */
export function classifyAgyLoginMenu(paneText: string): 'google-oauth-selected' | 'other-selected' | null {
  const lines = String(paneText ?? '').split(/\r?\n/).map((l) => l.replace(/[│]/g, '').trim());
  const headers = lines.reduce<number[]>((acc, l, i) => (/^Select login method:?$/i.test(l) ? [...acc, i] : acc), []);
  if (headers.length === 0) return null;
  // Exactly ONE menu block: a single header followed directly by its numbered option rows.
  if (headers.length > 1) return 'other-selected';
  const OPTION = /^(?:[>❯›]\s*)?\d+\.\s+\S/;
  const HIGHLIGHT = /^[>❯›]\s*\d+\./;
  const block: string[] = [];
  let end = headers[0]! + 1;
  for (; end < lines.length && OPTION.test(lines[end]!); end++) block.push(lines[end]!);
  if (block.length === 0) return 'other-selected';
  // A highlighted numbered row OUTSIDE the block makes the screen ambiguous.
  if (lines.some((l, i) => (i <= headers[0]! || i >= end) && HIGHLIGHT.test(l))) return 'other-selected';
  // The EXACT observed menu (agy 1.5.21): two rows in this order, Google OAuth the sole highlight.
  // A partly drawn block, an extra or unknown option, or a changed label fails closed.
  if (block.length !== 2) return 'other-selected';
  const [first, second] = block as [string, string];
  if (!/^[>❯›]\s*1\.\s*Google OAuth$/i.test(first)) return 'other-selected';
  if (!/^2\.\s*Use a Google Cloud project$/i.test(second)) return 'other-selected';
  return 'google-oauth-selected';
}

export interface AgyCliSignInPorts {
  startPane: (name: string, argv: readonly string[], env: NodeJS.ProcessEnv, cwd: string) => Promise<void>;
  capture: (name: string) => Promise<string>;
  /** Types text into the pane. The text may be the one-time code: the port must not log it. */
  typeSecret: (name: string, text: string) => Promise<void>;
  /** Sends one Enter to the pane (answers agy's login-method menu; never carries text). */
  pressEnter: (name: string) => Promise<void>;
  /** `tmux clear-history` then kill (P7). Always called once the pane started. */
  clearAndKill: (name: string) => Promise<void>;
  /** Open the URL in the account's own browser profile and return the one-time code. */
  obtainCode: (input: { url: string; email: string; accountId: string }) => Promise<AgyCodeOutcome>;
  /** agy's own identity line for the home (policy.verifyAgyHomeIdentity). */
  verifyIdentity: (home: string, expectedEmail: string) => Promise<'match' | 'mismatch' | 'unverified'>;
  isSignedIn: (home: string) => boolean;
  /** Owner item for a physical step: one action (D52). */
  raiseOwnerItem: (item: { key: string; title: string; action: string; url?: string }) => void;
  /** Agent repair queue (never Needs-you). */
  repair: (item: { home: string; accountId: string; detail: string }) => void;
  /** After a good sign-in of a REVIEW home: record its integrity manifest (D28). */
  onSignedIn?: (home: string) => void;
  log?: (line: string) => void;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

export type AgyCliSignInOutcome =
  | { ok: true }
  | { ok: false; step: 'start' | 'no-url' | 'login-menu' | 'code' | 'physical-step' | 'no-login' | 'identity'; detail: string };

export const AGY_CLI_SIGNIN_TIMEOUT_MS = 5 * 60_000;

/** Sign one home in as the account's recorded identity (§3.3, D52). */
export async function runAgyCliSignIn(input: {
  bin: string;
  home: string;
  accountId: string;
  /** The RECORDED identity of the pool row — the only account this home may hold. */
  recordedEmail: string;
  cwd: string;
  ports: AgyCliSignInPorts;
  baseEnv?: NodeJS.ProcessEnv;
  timeoutMs?: number;
}): Promise<AgyCliSignInOutcome> {
  const { ports } = input;
  const now = ports.now ?? Date.now;
  const sleep = ports.sleep ?? ((ms: number) => new Promise<void>((r) => { const t = setTimeout(r, ms); t.unref?.(); }));
  const log = (m: string): void => { try { ports.log?.(redactAgySignInText(m)); } catch { /* @silent-fallback-ok — logging only */ } };
  const { buildAgyEnv } = await import('./policy.js');
  const { AGY_NO_CREDIT_OVERFLOW_ARGS } = await import('./transport/agyHeadless.js');
  const name = `agy-signin-${input.accountId.replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 32)}`;
  const deadline = now() + (input.timeoutMs ?? AGY_CLI_SIGNIN_TIMEOUT_MS);
  const fail = (step: Exclude<AgyCliSignInOutcome, { ok: true }>['step'], detail: string): AgyCliSignInOutcome => {
    ports.repair({ home: input.home, accountId: input.accountId, detail: `sign-in ${step}: ${redactAgySignInText(detail)}` });
    return { ok: false, step, detail: redactAgySignInText(detail) };
  };
  try {
    await ports.startPane(name, [input.bin, ...AGY_NO_CREDIT_OVERFLOW_ARGS], buildAgyEnv(input.baseEnv ?? process.env, input.home, 'review'), input.cwd);
  } catch (err) {
    return fail('start', err instanceof Error ? err.message : 'start failed');
  }
  let signedIn = false;
  try {
    let url: string | null = null;
    let menuAnswered = false;
    let otherSelectedFrames = 0;
    while (!url && now() < deadline) {
      await sleep(1_000);
      const screen = await ports.capture(name);
      url = findAgySignInUrl(screen);
      if (!url && ports.isSignedIn(input.home)) { signedIn = true; break; }
      // agy 1.5.21+: answer the login-method menu ONCE, decided from this same fresh capture, only
      // when Google OAuth is the highlighted item. After the one Enter the menu is never classified
      // again (a transition frame must not fail a good choice); the deadline bounds the wait.
      if (!url && !menuAnswered) {
        const menu = classifyAgyLoginMenu(screen);
        if (menu === 'google-oauth-selected') {
          menuAnswered = true;
          log(`[antigravity-signin] ${input.accountId}: answered agy's login-method menu with Google OAuth`);
          await ports.pressEnter(name);
        } else if (menu === 'other-selected') {
          // Two frames in a row (1 s apart): a partly drawn first frame is not a verdict.
          if (++otherSelectedFrames >= 2) return fail('login-menu', 'agy showed a login-method menu with a choice other than Google OAuth highlighted');
        } else {
          otherSelectedFrames = 0;
        }
      }
    }
    if (!signedIn) {
      if (!url) return fail('no-url', 'agy did not show a sign-in link');
      log(`[antigravity-signin] ${input.accountId}: sign-in link shown; signing in as the recorded account`);
      const code = await ports.obtainCode({ url, email: input.recordedEmail, accountId: input.accountId });
      if (code.kind === 'physical-step') {
        ports.raiseOwnerItem({
          key: `antigravity-signin:${input.accountId}`,
          title: `Antigravity sign-in for ${input.recordedEmail} needs you`,
          action: code.action,
          ...(code.url ? { url: code.url } : {}),
        });
        return { ok: false, step: 'physical-step', detail: code.action };
      }
      if (code.kind === 'failed') return fail('code', code.detail);
      await ports.typeSecret(name, code.code);
      while (now() < deadline) {
        await sleep(1_000);
        if (ports.isSignedIn(input.home)) { signedIn = true; break; }
      }
      if (!signedIn) return fail('no-login', 'agy did not finish signing in');
    }
  } finally {
    // P7: the pane's scrollback held the sign-in screen; clear it and kill the pane.
    try { await ports.clearAndKill(name); } catch { /* @silent-fallback-ok — the reaper sweeps agy-signin-* panes */ }
  }
  const verdict = await ports.verifyIdentity(input.home, input.recordedEmail);
  if (verdict !== 'match') return fail('identity', `the home signed in but agy reports ${verdict === 'mismatch' ? 'a different account' : 'no account'}`);
  try { ports.onSignedIn?.(input.home); } catch { /* @silent-fallback-ok — the gate asks for a manifest and the repair re-records */ }
  log(`[antigravity-signin] ${input.accountId}: signed in as the recorded account`);
  return { ok: true };
}

// ── the tmux pane ports (P11) ────────────────────────────────────────────────

/** Runs tmux with argv (never a shell) and optional stdin; resolves stdout. */
export type AgyTmuxExec = (args: readonly string[], stdin?: string) => Promise<string>;

function defaultTmuxExec(tmuxPath: string): AgyTmuxExec {
  return (args, stdin) => new Promise((resolve, reject) => {
    const child = _execFile(tmuxPath, [...args], { timeout: 15_000, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => (err ? reject(err) : resolve(String(stdout))));
    guardChildStdin(child.stdin, 'agy sign-in tmux');
    if (stdin !== undefined) child.stdin?.end(stdin);
    else child.stdin?.end();
  });
}

/**
 * The pane side of `AgyCliSignInPorts` over tmux (P11):
 *  - startPane: `tmux new-session` whose command execs agy through `/usr/bin/env -i`
 *    with ONLY the review-purpose allowlist (no INSTAR_* — D74), the values set on
 *    the session with `-e` so the pane's shell has exactly them to pick from;
 *  - typeSecret: the code goes to `tmux load-buffer -b <name> -` on STDIN (never
 *    argv, so it is never in a process listing), then `paste-buffer -d` (the buffer
 *    is deleted as it is pasted) and Enter — never `send-keys <code>`;
 *  - clearAndKill: `clear-history` then `kill-session` (P7).
 * Targets use the `=name:` form (exact match; the trailing colon addresses the pane).
 */
export function agyTmuxSignInPanePorts(opts: { tmuxPath?: string; exec?: AgyTmuxExec } = {}): Pick<AgyCliSignInPorts, 'startPane' | 'capture' | 'typeSecret' | 'pressEnter' | 'clearAndKill'> {
  const tmux = opts.exec ?? defaultTmuxExec(opts.tmuxPath ?? 'tmux');
  const allow = agyEnvAllowlist('review');
  const pane = (name: string) => `=${name}:`;
  return {
    startPane: async (name, argv, env, cwd) => {
      const [bin, ...args] = argv;
      if (!bin) throw new Error('no agy binary');
      const filtered = filterAgyEnv(env, allow);
      const envArgs = Object.entries(filtered).flatMap(([k, v]) => ['-e', `${k}=${v}`]);
      await tmux(['new-session', '-d', '-s', name, '-c', cwd, ...envArgs, '/bin/sh', '-c', agyIsolatedExecLine(bin, args, allow)]);
    },
    capture: async (name) => tmux(['capture-pane', '-p', '-J', '-t', pane(name)]),
    typeSecret: async (name, text) => {
      const buffer = `agy-signin-${name}`;
      await tmux(['load-buffer', '-b', buffer, '-'], text);
      await tmux(['paste-buffer', '-d', '-b', buffer, '-t', pane(name)]);
      await tmux(['send-keys', '-t', pane(name), 'Enter']);
    },
    pressEnter: async (name) => { await tmux(['send-keys', '-t', pane(name), 'Enter']); },
    clearAndKill: async (name) => {
      try { await tmux(['clear-history', '-t', pane(name)]); } finally { await tmux(['kill-session', '-t', `=${name}`]); }
    },
  };
}
