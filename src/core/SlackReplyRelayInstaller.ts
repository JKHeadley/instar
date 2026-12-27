import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const PRIOR_SHIPPED_SLACK_RELAY_SHA256 = new Set([
  // Before a refused connection counted as not sent.
  'b1246580926bbd996ea41abd4c6af1061b03c0ae54ede992dd5fea5c6dbc03eb',
  // Last shipped relay with the 35-second request limit.
  'cbb15087ed5a10acb0e1b4aac2b93a3384a9b4851e97a9ce59fe98e6508ff29a',
  // Before a private session on Linux could reach the server through its sandbox proxy.
  'fb5e617cf5b0542727687e1e674d9e7f10c4710a78e697aa0d1d903e63b31744',
  // Version shipped through v1.3.2230, before the vault fallback for a stale or
  // missing session token and the Authorization header on stdin (reply-vault-fallback).
  'f26a01fd079942accd3084797c3cf2690a44a2d6b62b42a65f957e3e6d169c74',
  // Pre-release copy hand-installed on one machine with the vault fallback,
  // before its fix for the advisory and header tests (reply-vault-fallback r5).
  'fff0ebda14bc241ef389ca446b1fabdcc7a678d90588d8ef8b76c62ce0176358',
  // Org-policy 422 branch version (#3275), before the success line printed the
  // message timestamp and link (waiting-on-you-links).
  'f27c22a5c3cac05104c36548b8d9b5fe1c2ec67cc554bd54a4faf3930f24fa20',
  // B23 attribution version (#2862), before the org-policy 422 branch (org-never-actions).
  '9f784fc5fef12f407a2a18a89227378383874fb0250aa1c153ab07663a70defb',
  // Before JSON encoding avoided Bash here-string temporary files (owner live proof).
  'f16111eb9d39140c59199608fb040e9638033675e7029abf35cba559a9723dde',
  // Every historical repository-shipped template before the session-bound
  // neutral relay (PR #1518). Append-only: hashes are overwrite authority.
  '1813442032e435e4ecbf01467510e39a33c3feb3acb1407307c5569a65f30305',
  '7cf4aa77a87030708ca118f21ee8fffb5788f70fea2c184948b5050d6405e096',
  '818feffbcfecdc55ae18b3d80923246eed0cb1b7f2de6c7360174ae74b588088',
  '9b12ceb1f68d93f001d20d00178b09d97613a29909b611ef2519af5e9ff1bd23',
  'a85cfeab0d4cd77aa78f731de4bd414d8207a33b6dbad66b3f950d8c58411c8a',
  'b0efb1df25e12c37adf56277659563c064424fc44f0edb32fe42756d2b93e5c0',
  'e9270f267d896ad0d7763f5927da074aee0df2dd5610d3c4ccd2bc017fc0288b',
  'ea698ef54e0e48233d82225c6cfcf886f58c7939101d966cfafc5e85edcac6a4',
  // Before message-origin-all-platforms added the origin credential header.
  '0eb8b30594456cd5ea4a830077bb70a7e2d66e4aeaf11086d3aee462b27fcc2e',
  // Shipped by message-origin-all-platforms (932e1c851, #2669); missed when
  // memory-privacy changed the template in 0d9bd763d (#2705).
  '166438d58f0246699b6f4b0398983677faa0943feaf2c0c92b30d9d8d89a8fa7',
  // Before a bound session dropped a habitual channel-id argument (cloud-key recovery drill).
  'e9489783f4a85e6c0d38a2e46b4b1a2fd5d898c259484a01e6e02e326bc634c3',
  // Earlier revisions of this PR remain in first-parent history after its main merge.
  'be2654a519d8cf4d727ea65ca5dce19bb3e47839cc0748034ab4d97a0c11c881',
  '973691e6e54b7c0426d53679493b530ac72ed50364c526bff4fb1e44a1ba3342',
  // Shipped by cloud-key recovery (#2762) after this PR's earlier main merge.
  '4b3d610d88e7566dd6390721f97c697dcc533bf9e9b6d3731750d225f8c2986f',
  // Before the tone-reaction flags (attribution live test, 2026-11-06).
  '6321bf5ffd90842a05056e754c4b93c580a9f02a5f176bd0641fdbf6d7a2c23c',
]);

export interface SlackRelayInstallResult {
  installed: string[];
  current: string[];
  degraded: string[];
  errors: string[];
}

export function slackReplyRelayReadiness(stateDir: string, expectedTemplate: string): { ready: true } | { ready: false; reason: string } {
  const destination = path.join(stateDir, 'scripts', 'slack-reply.sh');
  try {
    const stat = fs.lstatSync(destination);
    if (!stat.isFile() || stat.isSymbolicLink()) return { ready: false, reason: 'canonical relay is not a regular non-symlink file' };
    if ((stat.mode & 0o111) === 0) return { ready: false, reason: 'canonical relay is not executable' };
    if (sha(fs.readFileSync(destination, 'utf8')) !== sha(expectedTemplate)) return { ready: false, reason: 'canonical relay bytes do not match the packaged template' };
    return { ready: true };
  } catch (err) {
    // @silent-fallback-ok: not silent, the caller logs this reason and refuses the spawn
    return { ready: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

export function isSlackConfigured(config: unknown): boolean {
  if (!config || typeof config !== 'object') return false;
  const messaging = (config as { messaging?: unknown }).messaging;
  return Array.isArray(messaging)
    && messaging.some((entry) => !!entry && typeof entry === 'object'
      && (entry as { type?: unknown }).type === 'slack'
      && (entry as { enabled?: unknown }).enabled !== false);
}

function sha(bytes: string): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function atomicInstall(destination: string, content: string): void {
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const tmp = path.join(path.dirname(destination), `.${path.basename(destination)}.${process.pid}.${randomUUID()}.tmp`);
  const fd = fs.openSync(tmp, 'wx', 0o755);
  try {
    fs.writeFileSync(fd, content, 'utf8');
    fs.fchmodSync(fd, 0o755);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, destination);
}

function reconcile(destination: string, content: string, result: SlackRelayInstallResult): void {
  reconcileRelayFile(destination, content, PRIOR_SHIPPED_SLACK_RELAY_SHA256, result);
}

/**
 * SHA-provenance install of one relay script (shared with the app reply relay): install when
 * absent, keep when current, overwrite a known prior-shipped version (keeping a .bak), and never
 * overwrite customized content (write `<dest>.new` and report it degraded).
 */
export function reconcileRelayFile(destination: string, content: string, priorShas: ReadonlySet<string>, result: SlackRelayInstallResult): void {
  const label = destination;
  try {
    let stat: fs.Stats;
    try {
      stat = fs.lstatSync(destination);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
      atomicInstall(destination, content);
      result.installed.push(label);
      return;
    }
    if (!stat.isFile() || stat.isSymbolicLink()) {
      result.errors.push(`${label}: destination is not a regular non-symlink file`);
      return;
    }
    const existing = fs.readFileSync(destination, 'utf8');
    const existingSha = sha(existing);
    const currentSha = sha(content);
    if (existingSha === currentSha) {
      if ((stat.mode & 0o777) !== 0o755) fs.chmodSync(destination, 0o755);
      result.current.push(label);
      return;
    }
    if (priorShas.has(existingSha)) {
      fs.copyFileSync(destination, `${destination}.bak.${existingSha.slice(0, 12)}`);
      atomicInstall(destination, content);
      result.installed.push(label);
      return;
    }
    const candidate = `${destination}.new`;
    atomicInstall(candidate, content);
    result.degraded.push(`${label}: customized content preserved; current candidate written to ${candidate}`);
  } catch (err) {
    result.errors.push(`${label}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export function ensureSlackReplyRelay(params: {
  projectDir: string;
  stateDir: string;
  config: unknown;
  template: string;
  claudeCompatibility?: boolean;
}): SlackRelayInstallResult {
  const result: SlackRelayInstallResult = { installed: [], current: [], degraded: [], errors: [] };
  if (!isSlackConfigured(params.config)) return result;
  reconcile(path.join(params.stateDir, 'scripts', 'slack-reply.sh'), params.template, result);
  if (params.claudeCompatibility !== false) {
    reconcile(path.join(params.projectDir, '.claude', 'scripts', 'slack-reply.sh'), params.template, result);
  }
  return result;
}

/**
 * Readiness for a spawn, repairing first: a relay left behind by an update is rewritten the way the
 * post-update migration would (known shipped versions only, with a backup; hand-edited content is
 * never overwritten and stays not ready). fb-73ad5b9e-f14.
 */
export function repairSlackReplyRelayIfStale(params: {
  projectDir: string;
  stateDir: string;
  config: unknown;
  template: string;
  warn?: (message: string) => void;
}): { ready: true } | { ready: false; reason: string } {
  const first = slackReplyRelayReadiness(params.stateDir, params.template);
  if (first.ready) return first;
  const repaired = ensureSlackReplyRelay(params);
  for (const line of [...repaired.degraded, ...repaired.errors]) params.warn?.(line);
  return slackReplyRelayReadiness(params.stateDir, params.template);
}
