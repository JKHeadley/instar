#!/usr/bin/env node
// safe-git-allow: pre-commit-bootstrap — read-only `git rev-parse --git-common-dir` to find the main checkout; runs before TS compile so cannot use SafeGitExecutor funnel.
/**
 * convergence-report-flag.cjs — decides whether the .husky/pre-commit hook
 * exports INSTAR_DEV_REQUIRE_CONVERGENCE_REPORT=1.
 *
 * The flag lives at specReview.requireConvergenceReport in an instar config
 * (docs/specs/CONVERGING-AUDIT-DEFAULT.md, Part B). The precommit script reads
 * no config (it runs pre-compile), so the hook threads the flag in as an env var.
 *
 * Why this file exists: the hook used to look only in the git checkout
 * (main checkout root, then cwd). On a fleet where agents live as standalone
 * homes, the live config is at ~/.instar/agents/<agent>/.instar/config.json and
 * NONE of the checkout paths exist, so an operator who set the flag to true got
 * no enforcement at all: the flag was unreachable, not merely unset (measured
 * 2026-11-02 and again 2026-12-09 on two machines).
 *
 * Candidates, all read; ANY one with requireConvergenceReport === true turns
 * the requirement on (the flag only ever makes the gate stricter, so the union
 * is the safe reading when several agents share a machine):
 *   1. $INSTAR_STATE_DIR/config.json
 *   2. $INSTAR_AGENT_HOME/.instar/config.json
 *   3. <main checkout root>/.instar/config.json, <main checkout root>/instar.config.json
 *   4. ./.instar/config.json, ./instar.config.json
 *   5. ~/.instar/agents/<each agent>/.instar/config.json
 *
 * Fail-open on read errors, as before: a missing or unparseable file is simply
 * not a vote for "on". Exit 0 = require the report, exit 1 = do not.
 */
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');

function candidatePaths({ env = process.env, home = os.homedir(), cwd = process.cwd(), mainRoot } = {}) {
  const paths = [];
  if (env.INSTAR_STATE_DIR) paths.push(path.join(env.INSTAR_STATE_DIR, 'config.json'));
  if (env.INSTAR_AGENT_HOME) paths.push(path.join(env.INSTAR_AGENT_HOME, '.instar', 'config.json'));
  if (mainRoot) {
    paths.push(path.join(mainRoot, '.instar', 'config.json'), path.join(mainRoot, 'instar.config.json'));
  }
  paths.push(path.join(cwd, '.instar', 'config.json'), path.join(cwd, 'instar.config.json'));
  const agentsDir = path.join(home, '.instar', 'agents');
  let names = [];
  try {
    names = fs.readdirSync(agentsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() || d.isSymbolicLink())
      .map((d) => d.name)
      .sort();
  } catch {
    // @silent-fallback-ok — no standalone agents on this machine.
  }
  for (const n of names) paths.push(path.join(agentsDir, n, '.instar', 'config.json'));
  return [...new Set(paths)];
}

function requiresConvergenceReport(paths) {
  for (const p of paths) {
    try {
      const c = JSON.parse(fs.readFileSync(p, 'utf8'));
      if (c && c.specReview && c.specReview.requireConvergenceReport === true) return p;
    } catch {
      // @silent-fallback-ok — absent/unreadable config is not a vote for "on".
    }
  }
  return null;
}

function resolveMainRoot() {
  try {
    const gcd = cp.execSync('git rev-parse --git-common-dir', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return path.dirname(path.resolve(gcd));
  } catch {
    return undefined;
  }
}

module.exports = { candidatePaths, requiresConvergenceReport };

if (require.main === module) {
  const hit = requiresConvergenceReport(candidatePaths({ mainRoot: resolveMainRoot() }));
  process.exit(hit ? 0 : 1);
}
