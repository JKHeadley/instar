#!/usr/bin/env node
/**
 * Book, release or list a Local Verify planned gap (src/localVerify/PlannedGapStore.ts) on this
 * machine's record, through the built store, so the binding rules stay the store's own.
 *
 *   node scripts/local-verify-book-gap.mjs approval-text --id PG-x --machine m_peer1 --start 2026-12-12T20:00:00Z --duration 5 [--margin 0] [--drain-from ISO]
 *       prints the exact booking message to send from the booking session (first line `BOOK <id>`)
 *   node scripts/local-verify-book-gap.mjs book --id PG-x --machine m_peer1 --start 2026-12-12T20:00:00Z --duration 5 \
 *       --duration-source "declared: live proof" --purpose "Live proof" --approval <message id> \
 *       [--margin 0] [--drain-from ISO --drain-basis TEXT] [--holds-main --chief-basis <message id>] [--booked-by NAME]
 *   node scripts/local-verify-book-gap.mjs release --id PG-x [--at ISO]      (default: now)
 *   node scripts/local-verify-book-gap.mjs list
 *
 * --machine defaults to this machine's id as the dispatcher asks about it (identity id, else
 * m_host_<hostname>; `list` prints it as selfMachineId); a peer is named by its configured machineId.
 * --state-dir DIR (default: $INSTAR_STATE_DIR, else ./.instar). The approving sessions are read from
 * that agent's config (`monitoring.localVerify.plannedGaps`); a gap written here binds only when its
 * approval checks out. Prints one JSON line; exits 1 when refused or stored without a binding verdict.
 */
import fs from 'node:fs';
import path from 'node:path';

const [cmd, ...rest] = process.argv.slice(2);
const args = {};
for (let i = 0; i < rest.length; i++) {
  const k = rest[i];
  if (!k.startsWith('--')) { console.error(`unexpected argument: ${k}`); process.exit(2); }
  const next = rest[i + 1];
  if (next === undefined || next.startsWith('--')) args[k.slice(2)] = true;
  else { args[k.slice(2)] = next; i++; }
}
const need = (k) => {
  if (typeof args[k] !== 'string' || !args[k]) { console.error(`missing --${k}`); process.exit(2); }
  return args[k];
};
const num = (k, dflt) => {
  if (args[k] === undefined && dflt !== undefined) return dflt;
  const n = Number(need(k));
  if (!Number.isFinite(n)) { console.error(`--${k} must be a number`); process.exit(2); }
  return n;
};
const out = (o) => { console.log(JSON.stringify(o)); process.exit(o.ok === false ? 1 : 0); };

const mod = await import('../dist/localVerify/PlannedGapStore.js');
const { PlannedGapStore, messageStoreApprovalResolver, parsePlannedGapPolicy } = mod;
const { localVerifyMachineId } = await import('../dist/localVerify/localVerifyMachineId.js');
const stateDir = path.resolve(typeof args['state-dir'] === 'string' ? args['state-dir'] : (process.env.INSTAR_STATE_DIR || '.instar'));
// This machine's id as the dispatcher asks about it (the shared accessor); the default for --machine.
const selfMachineId = localVerifyMachineId(stateDir);
const machineArg = () => (typeof args.machine === 'string' && args.machine ? args.machine : selfMachineId);
const policy = () => {
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(stateDir, 'config.json'), 'utf-8'));
    return parsePlannedGapPolicy(cfg?.monitoring?.localVerify?.plannedGaps);
  } catch { return parsePlannedGapPolicy(null); } // @silent-fallback-ok — no readable config: no gap binds (the store's fail-closed default)
};
const store = new PlannedGapStore({ stateDir, resolveApproval: messageStoreApprovalResolver(stateDir), policy });

if (cmd === 'approval-text') {
  const id = need('id');
  const machine = machineArg();
  const start = Date.parse(need('start'));
  if (!Number.isFinite(start)) out({ ok: false, reason: 'bad-start' });
  const end = start + Math.round((num('duration') + num('margin', 0)) * 60_000);
  const drain = args['drain-from'] ? Date.parse(args['drain-from']) : start - 60 * 60_000;
  const iso = (t) => new Date(t).toISOString();
  console.log(`BOOK ${id}\nPlanned gap ${id} on ${machine}: window ${iso(start)} to ${iso(end)}, drain from ${iso(drain)}.`);
  process.exit(0);
} else if (cmd === 'book') {
  const r = store.book({
    id: need('id'), machine: machineArg(), startAt: need('start'),
    durationMinutes: num('duration'), marginMinutes: num('margin', 0), durationSource: need('duration-source'),
    ...(args['drain-from'] ? { drainFrom: need('drain-from'), drainBasis: need('drain-basis') } : {}),
    holdsMain: args['holds-main'] === true, chiefBasisMessageId: typeof args['chief-basis'] === 'string' ? args['chief-basis'] : null,
    purpose: need('purpose'), bookedBy: typeof args['booked-by'] === 'string' ? args['booked-by'] : (policy().bookerSession ?? 'line-operator'),
    approvalMessageId: need('approval'),
  });
  if (!r.ok) out(r);
  // The single-row approval can pass while the dispatcher ignores the gap for spacing.
  const { gaps, ignored, recordError } = store.list();
  const { gap, daily } = r;
  const active = gaps.some(g => g.id === gap.id && g.createdAt === gap.createdAt && !g.releasedAt);
  if (!recordError && active) out({ ok: true, gap, binding: { binding: true }, daily });
  const reason = recordError ?? ignored.find(g => g.id === gap.id)?.reason ?? 'gap-not-active';
  out({ ok: false, stored: true, gap, binding: { binding: false, reason }, reason: 'not-binding', daily });
} else if (cmd === 'release') {
  const r = store.release(need('id'), typeof args.at === 'string' ? args.at : Date.now());
  out(r);
} else if (cmd === 'list') {
  out({ ok: true, selfMachineId, ...store.list() });
} else {
  console.error('usage: local-verify-book-gap.mjs approval-text|book|release|list [--flags]; see the header');
  process.exit(2);
}
