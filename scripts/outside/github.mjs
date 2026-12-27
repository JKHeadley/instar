#!/usr/bin/env node
// github.mjs ASK ANSWER: has the test files of ASK run on GitHub's machines (.github/workflows/outside-tests.yml on main)
// and writes ANSWER, one report per kind of test (src/localVerify/outsideRun.ts says what is asked and what is accepted).
// Ends with 1 and no ANSWER on any doubt. Stopped from outside, it cancels its run there first.
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

export const WORKFLOW = 'outside-tests.yml';
export const PARTS = 10;
const LOOK_MS = 15_000;
/** So long after the start the run must be visible, and one of its parts must have begun. */
const VISIBLE_MS = 3 * 60_000;
const BEGUN_MS = 8 * 60_000;

/** The one run of this name: started by hand on main, first attempt. Null while it is not visible; throws when it is not clear. */
export function pickRun(runs, name) {
  const mine = runs.filter((r) => r.displayTitle === name);
  if (mine.length === 0) return null;
  const [run] = mine;
  if (mine.length > 1 || run.event !== 'workflow_dispatch' || run.headBranch !== 'main' || run.attempt !== 1) throw new Error('unclear run');
  return run;
}

/** One report per kind out of all parts. Every part must be there with the same tree and Node version. */
export function joinParts(parts, count, run) {
  if (parts.length !== count || new Set(parts.map((p) => p.part)).size !== count) throw new Error('a part is missing');
  const [first] = parts;
  if (parts.some((p) => p.tree !== first.tree || p.node !== first.node || p.root !== first.root)) throw new Error('the parts differ');
  const reports = ['unit', 'integration', 'e2e'].flatMap((lane) => {
    const ran = parts.flatMap((p) => (p.lanes[lane] ? [p.lanes[lane]] : []));
    if (!ran.length) return [];
    const json = { success: ran.every((r) => r.json.success === true), testResults: ran.flatMap((r) => r.json.testResults) };
    for (const key of ['numTotalTestSuites', 'numPassedTestSuites', 'numFailedTestSuites', 'numPendingTestSuites', 'numTotalTests', 'numPassedTests', 'numFailedTests', 'numPendingTests', 'numTodoTests']) {
      json[key] = ran.reduce((n, r) => n + r.json[key], 0);
    }
    // A number that is not whole, or an unknown count of errors, is refused by the reader of the answer.
    return [{
      host: 'linux', lane, rootDir: first.root, json: JSON.stringify(json), exitCode: Math.max(...ran.map((r) => r.exitCode)), signal: null,
      seconds: Math.max(...ran.map((r) => r.seconds)), unhandledErrors: ran.every((r) => Number.isInteger(r.unhandledErrors)) ? ran.reduce((n, r) => n + r.unhandledErrors, 0) : null,
    }];
  });
  return { run, tree: first.tree, node: first.node, reports };
}

/** The agent's own login out of its vault, and its own program. A login this process inherited is never used: without its own it throws. */
export function agentLogin(agentHome, inherited, createResolver) {
  const env = { ...inherited };
  for (const key of ['GITHUB_TOKEN', 'GH_TOKEN', 'GH_ENTERPRISE_TOKEN', 'GITHUB_ENTERPRISE_TOKEN', 'GH_HOST', 'GH_CONFIG_DIR']) delete env[key];
  return createResolver({ stateDir: path.join(agentHome, '.instar'), env })();
}

async function main([askFile, answerFile]) {
  const ask = JSON.parse(fs.readFileSync(askFile, 'utf8'));
  const { createAuthenticatedGitHubCliRuntimeResolver } = await import('../../dist/core/githubRuntime.js');
  const { executable, env } = agentLogin(ask.agentHome, process.env, createAuthenticatedGitHubCliRuntimeResolver);
  const run = promisify(execFile);
  const github = async (...args) => (await run(executable, [...args, '-R', ask.repo], { env, maxBuffer: 1 << 26, timeout: 120_000 })).stdout;
  const look = async () => pickRun(JSON.parse(await github('run', 'list', '--workflow', WORKFLOW, '--limit', '20', '--json', 'databaseId,displayTitle,status,conclusion,headBranch,event,attempt')), name);
  const name = `outside ${crypto.randomBytes(12).toString('hex')}`;
  const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
  let id = null;
  const cancel = async () => {
    try {
      id ??= (await look())?.databaseId ?? null;
      if (id !== null) await github('run', 'cancel', String(id));
    } catch { /* it ends by its own time limit */ }
  };
  process.once('SIGTERM', () => { void cancel().finally(() => process.exit(1)); });
  const folder = fs.mkdtempSync(path.join(path.dirname(answerFile), 'outside-')); // the asker clears its own folder
  try {
    const inputs = { name, head: ask.head, base: ask.base, tree: ask.tree, node: ask.node, home: JSON.stringify(ask.home) };
    await github('workflow', 'run', WORKFLOW, '--ref', 'main', ...Object.entries(inputs).flatMap(([k, v]) => ['-f', `${k}=${v}`]));
    const start = Date.now();
    let found = null;
    // The caller's own time limit ends this loop when the run never does.
    for (;;) {
      await wait(LOOK_MS);
      found = await look();
      if (found) id = found.databaseId;
      if (found?.status === 'completed') break;
      if (!found && Date.now() - start > VISIBLE_MS) throw new Error('no run became visible');
      if (found && found.status !== 'in_progress' && Date.now() - start > BEGUN_MS) throw new Error('no part began');
    }
    if (found.conclusion !== 'success') throw new Error(`the run ended with ${found.conclusion}`);
    await github('run', 'download', String(id), '--dir', folder);
    const parts = fs.readdirSync(folder).map((d) => JSON.parse(fs.readFileSync(path.join(folder, d, 'part.json'), 'utf8')));
    fs.writeFileSync(answerFile, JSON.stringify(joinParts(parts, PARTS, `github/${id}`)));
  } catch (e) {
    await cancel();
    throw e;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => { console.error(String(e?.message ?? e).slice(0, 300)); process.exit(1); });
}
