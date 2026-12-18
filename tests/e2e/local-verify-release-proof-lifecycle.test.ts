// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier-3 lifecycle test for the local release proof (Operations release-proof-20261218.md).
 * The service is built through buildLocalVerifyService (what server.ts calls), on an agent home whose
 * verify root holds a REAL Git fixture of #4750's shape. Proves the releaseProof seam is wired to the
 * real isolated calculation (not a no-op, not absent): it reproduces the tested merge, predicts the
 * landing on the release, and gives exactly the certified release digest, leaving nothing behind;
 * and the service's own release check credits a stale-preview pass through it, once, with the audit row.
 * GitHub reads are stand-ins; the Git work is real and needs no network (the verifier clone is complete).
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { buildLocalVerifyService } from '../../src/localVerify/localVerifyWiring.js';
import type { LocalVerifyServiceSeams } from '../../src/localVerify/LocalVerifyService.js';
import { computePolicyHash } from '../../src/localVerify/policy.js';
import type { LocalVerifyRecord } from '../../src/localVerify/record.js';
import { releaseDelta } from '../../src/localVerify/releaseDelta.js';

const ROOT = path.resolve(__dirname, '..', '..');
const DIST_ENTRY = path.join(ROOT, 'dist', 'localVerify', 'runVerifyMain.js');
const REPO = 'JKHeadley/instar';
const roots: string[] = [];
afterEach(() => { for (const d of roots.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'release-proof-lifecycle' }); });

const pkg = (v: string) => `{\n  "name": "x",\n  "version": "${v}",\n  "private": true\n}\n`;
// releaseDelta needs both manifests at matching versions (package.json and package-lock.json, packages[""] too).
const lock = (v: string) => `{\n  "name": "x",\n  "version": "${v}",\n  "packages": {\n    "": {\n      "name": "x",\n      "version": "${v}"\n    }\n  }\n}\n`;
const HEX64 = /^[0-9a-f]{64}$/;

/** An agent home (an instar source checkout shape) whose verify root has a complete clone of the fixture. */
function home() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvrpe-')));
  roots.push(root);
  const work = path.join(root, 'work');
  const h = path.join(root, 'home');
  const verifyRoot = path.join(h, '.worktrees', '.verify');
  fs.mkdirSync(work, { recursive: true });
  fs.mkdirSync(verifyRoot, { recursive: true });
  const git = (args: string[], cwd = work): string => SafeGitExecutor.run(args, { cwd, operation: 'release-proof-lifecycle' }).trim();
  const write = (rel: string, text: string) => { fs.mkdirSync(path.join(work, path.dirname(rel)), { recursive: true }); fs.writeFileSync(path.join(work, rel), text); };
  const commit = (msg: string) => { git(['add', '-A']); git(['commit', '-q', '-m', msg]); return git(['rev-parse', 'HEAD']); };
  git(['init', '-q', '-b', 'main']);
  git(['config', 'user.name', 'Fixture']);
  git(['config', 'user.email', 'fixture@example.invalid']);
  git(['config', 'commit.gpgsign', 'false']);
  git(['config', 'merge.directoryRenames', 'false']);
  write('package.json', pkg('1.0.1')); write('package-lock.json', lock('1.0.1')); write('src/a.ts', 'a\n');
  write('upgrades/next/README.md', 'pending notes\n'); write('upgrades/next/fix-a.md', 'note a\n');
  const T = commit('T (545cce14)');
  git(['checkout', '-q', '-b', 'pr']);
  write('src/b.ts', 'b\n'); write('upgrades/next/pr-b.md', 'note b\n');
  const H = commit('H (70aeb2bb)');
  git(['checkout', '-q', 'main']);
  write('package.json', pkg('1.0.2')); write('package-lock.json', lock('1.0.2'));
  SafeFsExecutor.safeRmSync(path.join(work, 'upgrades/next/fix-a.md'), { force: true, operation: 'release-proof-lifecycle' });
  write('upgrades/1.0.2.md', 'note a\n');
  const R = commit('chore: release v1.0.2 [skip ci]');
  git(['clone', '-q', '--bare', work, path.join(verifyRoot, 'repo.git')], root);
  fs.mkdirSync(path.join(h, '.git'), { recursive: true });
  fs.mkdirSync(path.join(h, 'scripts'), { recursive: true });
  fs.writeFileSync(path.join(h, 'scripts', 'safe-merge.mjs'), '// stand-in\n');
  const stateDir = path.join(h, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'local-verify'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'state', 'local-verify', 'main-health.json'), JSON.stringify({ /* state-registry: local-verify-main-health */
    v: 1, machineId: 'm_e2e', state: 'healthy', redHead: null, lastGreenHead: T, reason: 'green', updatedAt: new Date().toISOString(),
  }));
  const tree = (rev: string) => git(['rev-parse', `${rev}^{tree}`]);
  const mergeTree = (a: string, b: string) => git(['merge-tree', '--write-tree', a, b]).split('\n')[0];
  const read = async (resource: string): Promise<string | null> => {
    const b = /^blobs\/([0-9a-f]{40})$/.exec(resource);
    if (b) return JSON.stringify({ sha: b[1], encoding: 'base64', content: Buffer.from(git(['cat-file', 'blob', b[1]]) + '\n').toString('base64') });
    const m = /^trees\/([0-9a-f]{40})$/.exec(resource);
    if (!m) return null;
    const entries = git(['ls-tree', '-z', m[1]]).split('\0').filter(Boolean).map((rec) => {
      const t = rec.indexOf('\t'); const [mode, type, sha] = rec.slice(0, t).split(' ');
      return { path: rec.slice(t + 1), mode, type, sha };
    });
    return JSON.stringify({ sha: m[1], truncated: false, tree: entries });
  };
  const svc = buildLocalVerifyService({
    config: { enabled: true, operatorGhLogin: 'JKHeadley', performanceCores: false }, expectedGhLogin: 'EchoOfDawn',
    repo: REPO, repoPath: h, stateDir, agentHome: h, machineId: 'm_e2e', mainEntry: DIST_ENTRY,
  });
  expect(svc.reason).toBeNull();
  return { h, verifyRoot, stateDir, ids: { T, H, R }, tree, mergeTree, read, svc: svc.service! };
}

describe('local release proof lifecycle (production wiring, real Git)', () => {
  it('wires the real isolated calculation: the exact tested tree, the landing prediction and the certified digest', async () => {
    const f = home();
    try {
      const seams = (f.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
      expect(typeof seams.releaseProof).toBe('function');
      const certified = await releaseDelta(f.read, f.tree(f.ids.T), f.tree(f.ids.R), '1.0.2');
      expect(certified).toMatch(HEX64);
      const r = await seams.releaseProof!({ testedBase: f.ids.T, mainSha: f.ids.R, headSha: f.ids.H });
      expect(r).toMatchObject({ ok: true, testedTree: f.mergeTree(f.ids.T, f.ids.H), prospectiveTree: f.mergeTree(f.ids.R, f.ids.H),
        delta: certified, fetched: false });
      const left = path.join(f.verifyRoot, 'release-proof');
      expect(fs.existsSync(left) ? fs.readdirSync(left).filter((n) => n.startsWith('rp-')) : []).toEqual([]);
    } finally { f.svc.shutdown(); }
  });

  it('the service\'s release check credits a stale-preview pass through the wired proof, with its audit row', async () => {
    const f = home();
    try {
      const seams = (f.svc as unknown as { seams: LocalVerifyServiceSeams }).seams;
      const cfg = (f.svc as unknown as { cfg: { verifierVersion: string; nodeVersion: string } }).cfg;
      const certified = (await releaseDelta(f.read, f.tree(f.ids.T), f.tree(f.ids.R), '1.0.2'))!;
      expect(certified).toMatch(HEX64);
      seams.commitInfo = async (h) => h === f.ids.R ? { subject: 'chore: release v1.0.2 [skip ci]', parents: [f.ids.T], tree: f.tree(f.ids.R),
        files: [{ filename: 'package-lock.json' }, { filename: 'upgrades/1.0.2.md' }, { filename: 'upgrades/next/fix-a.md' }],
        releaseDelta: certified } : null;
      // GitHub's cached preview still names the tested base as the first parent (the 18 Dec shape).
      seams.prospectiveMergeTree = async () => ({ state: 'OPEN', baseRefName: 'main', baseSha: f.ids.T, headSha: f.ids.H,
        mergeable: 'MERGEABLE', commitSha: 'f'.repeat(40), parents: [f.ids.T, f.ids.H], tree: f.mergeTree(f.ids.T, f.ids.H) }) as never;
      const lane = { gating: true, files: 1, tests: 1, passed: 1, failed: 0, skipped: 0, todo: 0, seconds: 1 };
      const rec: LocalVerifyRecord = {
        repo: REPO, pr: 4750, headSha: f.ids.H, baseSha: f.ids.T, baseRefName: 'main', mergeTree: f.mergeTree(f.ids.T, f.ids.H),
        lanes: [{ name: 'unit', ...lane }, { name: 'integration', ...lane }, { name: 'e2e', ...lane }],
        nodeVersion: cfg.nodeVersion, machineId: 'm_e2e', startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(),
        outcome: 'success', harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false,
        verifierVersion: cfg.verifierVersion, policyHash: computePolicyHash(),
      } as LocalVerifyRecord;
      const check = (f.svc as unknown as { matchesReleasePreview(r: LocalVerifyRecord, b: string): Promise<boolean> }).matchesReleasePreview.bind(f.svc);
      expect(await check(rec, f.ids.R)).toBe(true);
      const rows = fs.readFileSync(f.svc.auditPath, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);
      expect(rows.filter((r) => r.event === 'merge-handoff-release-proof')).toEqual([expect.objectContaining({
        source: 'local', credit: true, pr: 4750, testedBase: f.ids.T, release: f.ids.R, delta: certified,
        prospectiveTree: f.mergeTree(f.ids.R, f.ids.H) })]);
    } finally { f.svc.shutdown(); }
  });
});
