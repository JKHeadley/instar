#!/usr/bin/env node
// Decides whether main's long tests at GitHub start now (.github/workflows/main-tests.yml). Run by its first job.
// GitHub gives the whole account 20 machines at once; a full run after every landing held ten of them nearly all day
// (26 December 2026: 11,359 machine minutes for 21 results). So: once an hour, at once after a red, never the same commit twice.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

/** An hour between two starts; a little less, because GitHub's clock starts late rather than early. */
export const EVERY_MS = 55 * 60_000;
const ANSWER = new Set(['success', 'failure', 'timed_out']);

/** Landings among these commits; the release commits behind them change only the version. */
export const landings = (commits) => commits.map((c) => c.commit.message.split('\n')[0]).filter((title) => !title.includes('[skip ci]'));

/**
 * The runs that tested something, newest first. A cancelled run did not, nor did a red one whose tests never started
 * because the first job failed. Only the newest reds are asked about: behind a real answer nothing depends on it.
 */
export function answers(runs, testsRan) {
  const rows = runs.filter((r) => ANSWER.has(r.conclusion));
  while (rows.length && rows[0].conclusion !== 'success' && !testsRan(rows[0].id)) rows.shift();
  return rows;
}

/**
 * `runs`: what `answers` returned.
 * `since(sha)`: the landings from that commit to the one at hand; null when it is not an older commit of the same line.
 */
export function decide({ event, onMain, now, runs, since }) {
  const last = runs[0];
  const base = onMain ? last?.head_sha ?? '' : '';
  if (event === 'workflow_dispatch') return { go: true, why: 'started by hand', base };
  if (!last) return { go: true, why: 'main was not tested here before', base };
  const landed = since(last.head_sha);
  if (!landed?.length) return { go: false, why: 'no landing since the last tested commit', base };
  if (last.conclusion !== 'success') return { go: true, why: 'the last run was red and something has landed since', base };
  if (now - Date.parse(last.run_started_at) >= EVERY_MS) return { go: true, why: 'an hour has passed and something has landed', base };
  return { go: false, why: 'the last run was green and began less than an hour ago', base };
}

/** What the run's page says: every landing since the last green run, because one of them made it red if it is red. */
export function summary({ go, why }, sha, runs, since) {
  const lines = [`${go ? 'Testing' : 'Not testing'} ${sha.slice(0, 8)}: ${why}.`];
  const green = runs.find((r) => r.conclusion === 'success');
  const landed = go && green ? since(green.head_sha) : null;
  if (landed) lines.push('', `Landed since the last green run (${green.head_sha.slice(0, 8)}, ${green.run_started_at}):`, ...landed.map((title) => `- ${title}`));
  return lines.join('\n') + '\n';
}

function main(env) {
  const repo = `repos/${env.GITHUB_REPOSITORY}`;
  const api = (...args) => {
    for (let left = 2; ; left--) {
      try { return JSON.parse(execFileSync('gh', ['api', ...args], { encoding: 'utf8', timeout: 60_000, maxBuffer: 1 << 26 }) || 'null'); }
      catch (e) { if (left === 0) throw e; }
    }
  };
  const finished = api(`${repo}/actions/workflows/main-tests.yml/runs?branch=main&status=completed&per_page=100`,
    '--jq', '[.workflow_runs[] | {id, head_sha, conclusion, run_started_at}]');
  const runs = answers(finished, (id) => api(`${repo}/actions/runs/${id}/jobs?per_page=100`, '--jq', '[.jobs[] | select(.conclusion != "skipped") | .name]')
    .some((name) => /^(Unit|Integration|E2E) Tests\b/.test(name)));
  const known = new Map();
  const since = (sha) => {
    if (!known.has(sha)) {
      const c = api(`${repo}/compare/${sha}...${env.GITHUB_SHA}`, '--jq', '{status, commits: [.commits[] | {commit: {message: .commit.message}}]}');
      known.set(sha, c.status === 'ahead' ? landings(c.commits) : null);
    }
    return known.get(sha);
  };
  const answer = decide({ event: env.GITHUB_EVENT_NAME, onMain: env.GITHUB_REF === 'refs/heads/main', now: Date.now(), runs, since });
  const text = summary(answer, env.GITHUB_SHA, runs, since);
  console.log(text);
  fs.appendFileSync(env.GITHUB_STEP_SUMMARY, text);
  fs.appendFileSync(env.GITHUB_OUTPUT, `go=${answer.go}\nbase=${answer.base}\n`);
  if (answer.go) return;
  // A run that tested nothing must not end as a success: whoever reads main's newest result would take it for a green.
  // Cancelled is no answer. If the cancelling itself fails, this job fails: a false red is looked at, a false green is not.
  execFileSync('gh', ['run', 'cancel', env.GITHUB_RUN_ID, '--repo', env.GITHUB_REPOSITORY], { stdio: 'inherit', timeout: 60_000 });
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 180_000);
  throw new Error('Nothing to test, and this run was not cancelled within three minutes');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main(process.env);
