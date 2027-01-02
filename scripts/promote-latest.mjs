#!/usr/bin/env node
/**
 * Decides whether the npm mark "latest" may move to an already published version.
 * It writes nothing. Used by .github/workflows/promote-latest.yml:
 *   check <version> [back]   prints "name=" and "text=" for the next steps
 *   readback <version>   waits until npm shows the move (npm can be minutes late)
 *
 * Every self-updating agent loads the whole package whenever "latest" moves, so it moves at most once a day.
 * The day is counted by a git tag that is created BEFORE the write: a tag can be created only once, and an
 * interrupted run leaves it behind. If the newest tag does not match what npm calls "latest", the last move
 * is uncertain and nothing moves until it is settled. The tag holds the version as its text and points
 * at the commit the workflow runs on: a workflow may be refused a tag on an older commit with other workflow files.
 *
 * One step back is possible, also on the same day: only to the version "latest" had before the newest move, which that
 * move's tag names ("1.3.11 from 1.3.10"). Agents that already took the newer version keep it.
 */
import { pathToFileURL } from 'node:url';

export const TAG = 'latest-moved/';
const EXACT = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function newer(a, b) {
  const [x, y] = [a, b].map((v) => EXACT.exec(v)?.slice(1).map(Number));
  if (!x || !y) throw new Error(`"${a}" and "${b}" must both be exact versions`);
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
}

/** The date in California, as '2026-12-30'. */
export function pacific(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(ms).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

/**
 * @param {{version: string, day: string, registry: any, statement: any, moves: {name: string, version?: string}[]}} o
 *   day: the date in California when the run began, taken before anything is read.
 *   moves: every tag under latest-moved/, name without that prefix; the newest with the version it holds and the one before it.
 *   back: undo the newest move instead of moving on.
 * @returns {string} the name of the tag to create
 */
export function decide({ version, day, registry, statement, moves, back = false }) {
  const no = (why) => { throw new Error(why); };
  if (!EXACT.test(version)) no(`"${version}" is not one exact published version; ranges and marks are refused.`);
  const it = registry?.versions?.[version] ?? no(`${version} is not published.`);
  if (it.deprecated) no(`${version} is marked as deprecated.`);
  const latest = registry['dist-tags']?.latest;
  if (!EXACT.test(latest ?? '')) no('npm does not say which version is "latest".');
  if (!back && !newer(version, latest)) no(`${version} is not newer than the present "latest" (${latest}).`);
  if (!/^[0-9a-f]{40}$/.test(it.gitHead ?? '')) no(`${version} does not name the commit it was built from.`);
  // "npm audit signatures" in the workflow checks the signature; here: does the statement speak of this build, by our release workflow?
  const want = Buffer.from(String(it.dist?.integrity ?? '').replace(/^sha512-/, ''), 'base64').toString('hex');
  const flow = statement?.predicate?.buildDefinition?.externalParameters?.workflow;
  if (want.length !== 128 || statement?.subject?.[0]?.digest?.sha512 !== want
    || flow?.repository !== 'https://github.com/JKHeadley/instar' || flow?.path !== '.github/workflows/publish.yml'
    || flow?.ref !== 'refs/heads/main') no(`${version} has no statement that our release workflow built it.`);
  if (!Array.isArray(moves)) no('the record of earlier moves could not be read.');
  const last = [...moves].sort((a, b) => (a.name < b.name ? -1 : 1)).at(-1);
  if (last && last.version !== latest) {
    no(`the last move (${last.name}) does not match the present "latest" (${latest}): it has to be settled first.`);
  }
  const lastDay = last?.name.slice(0, day.length);
  if (last && lastDay > day) no(`a move is recorded for a later day (${last.name}).`);
  if (back) {
    if (!last || last.from !== version) no(`${version} is not the version "latest" had before the newest move.`);
    return `${day}-back`;
  }
  if (lastDay === day) no(`"latest" has already moved today (${last.name}).`);
  return day;
}

const REGISTRY = process.env.PROMOTE_REGISTRY || 'https://registry.npmjs.org';
const API = process.env.PROMOTE_API || 'https://api.github.com';

async function json(url, headers = {}) {
  const r = await fetch(url, { headers: { 'cache-control': 'no-cache', ...headers }, signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`);
  return r.json();
}

/** The day is taken before the first read, so slow answers over midnight still count for the day the run began. */
export async function check(version, { now = Date.now, read = json, back = false } = {}) {
  const day = pacific(now());
  if (!EXACT.test(version)) throw new Error(`"${version}" is not one exact published version; ranges and marks are refused.`);
  const registry = await read(`${REGISTRY}/instar`);
  const all = registry.versions?.[version] ? (await read(`${REGISTRY}/-/npm/v1/attestations/instar@${version}`)).attestations : [];
  const raw = all.find((a) => a.predicateType === 'https://slsa.dev/provenance/v1')?.bundle?.dsseEnvelope?.payload;
  const git = (what) => read(`${API}/repos/${process.env.GITHUB_REPOSITORY}/git/${what}`, { authorization: `Bearer ${process.env.GITHUB_TOKEN}` });
  const moves = (await git(`matching-refs/tags/${TAG}`))
    .map((r) => ({ name: r.ref.slice(`refs/tags/${TAG}`.length), id: r.object.sha }))
    .sort((a, b) => (a.name < b.name ? -1 : 1));
  if (moves.length) [moves.at(-1).version, moves.at(-1).from] = (await git(`tags/${moves.at(-1).id}`)).message.trim().split(' from ');
  const name = decide({
    version, day, registry,
    statement: raw ? JSON.parse(Buffer.from(raw, 'base64').toString('utf8')) : null,
    moves,
    back,
  });
  return `name=${TAG}${name}\ntext=${version}${back ? '' : ` from ${registry['dist-tags'].latest}`}`;
}

async function readback(version) {
  for (let i = 1; i <= 40; i++) {
    let now = 'nothing (no answer)';
    try { now = (await json(`${REGISTRY}/instar`))['dist-tags']?.latest; } catch (e) { console.log(`look ${i}: ${e.message}`); }
    if (now === version) { console.log(`"latest" is ${version}`); return; }
    console.log(`look ${i}: npm still says ${now}`);
    await new Promise((r) => setTimeout(r, Number(process.env.PROMOTE_PAUSE_MS || 15_000)));
  }
  throw new Error(`npm does not show ${version} as "latest". The day is used up. If npm shows it later, tomorrow goes on by itself; if not, it has to be settled.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [what, version = '', back = ''] = process.argv.slice(2);
  const run = { check: async () => console.log(await check(version, { back: back === 'back' })), readback: () => readback(version) }[what];
  if (!run) { console.error('usage: promote-latest.mjs check <version> [back] | readback <version>'); process.exit(2); }
  run().catch((e) => { console.error(`REFUSED: ${e.message}`); process.exit(1); });
}
