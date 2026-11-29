/**
 * Independent cross-check for the project roster inventory (docs/specs/project-roster-shadow-inventory.md, maturation
 * plan, dev-agent-live stage). It joins the same two inputs again with separate, deliberately plain code and reports
 * whether every row agrees with the main join on class and project set: canonical Telegram rows, non-Telegram bindings
 * and projects with no conversation. Malformed records and keys are the main join's own precedence cases and are left
 * out on both sides; `skipped` counts them, so a skip is never mistaken for a full match. A disagreement is a defect in
 * one of the two joins; it is recorded in the daily record and decides nothing.
 */
import type { InventoryRow, RegistryProject, RosterBinding } from './projectRosterInventory.js';

const OPEN = new Set(['active', 'paused', 'halted', 'awaiting-user']);
const CLOSED = new Set(['completed', 'archived', 'abandoned']);

function topicOf(v: unknown): string | null {
  const s = typeof v === 'number' ? String(v) : v;
  if (typeof s !== 'string' || !/^[1-9][0-9]*$/.test(s) || !Number.isSafeInteger(Number(s))) return null;
  return s;
}

export function compareRosterInventory(projects: RegistryProject[], bindings: RosterBinding[], rows: InventoryRow[]): { match: boolean; mismatches: number; compared: number; skipped: number } {
  const byId = new Map(projects.map((p) => [p.id, p]));
  const known = (p: RegistryProject | undefined) => !!p && typeof p.status === 'string' && (OPEN.has(p.status) || CLOSED.has(p.status));
  const topics = new Map<string, { open: string[]; closed: string[]; odd: boolean; binding: RosterBinding | null }>();
  const at = (t: string) => { let e = topics.get(t); if (!e) { e = { open: [], closed: [], odd: false, binding: null }; topics.set(t, e); } return e; };
  // Expected rows, keyed by "class|key" for keyed rows and "class|#id" for registry-no-conversation; value = sorted project ids.
  const expected = new Map<string, string>();
  let skipped = 0;
  for (const p of projects) {
    const hasKey = p.telegramTopicId !== undefined && p.telegramTopicId !== null && p.telegramTopicId !== '';
    if (!hasKey) { if (known(p) && OPEN.has(p.status)) expected.set(`registry-no-conversation|#${p.id}`, p.id); continue; }
    const t = topicOf(p.telegramTopicId);
    if (!t) { skipped++; continue; } // malformed keys are the main join's own precedence case; left out on both sides
    if (!known(p)) at(t).odd = true; else if (OPEN.has(p.status)) at(t).open.push(p.id); else at(t).closed.push(p.id);
  }
  for (const b of bindings) {
    if (!b.conversationKey.startsWith('telegram:')) { expected.set(`not-comparable|${b.conversationKey}`, ''); continue; }
    const t = topicOf(b.conversationKey.slice('telegram:'.length));
    if (t) at(t).binding = b; else skipped++;
  }
  const skipKeys = new Set<string>();
  for (const [t, e] of topics) {
    const key = `telegram:${t}`;
    const id = e.binding?.initiativeId ?? null;
    const named = id !== null ? byId.get(id) : undefined;
    if (e.odd || (named && !known(named))) { skipKeys.add(key); skipped++; continue; }
    const set = (ids: string[]) => [...new Set(ids)].sort().join(',');
    if (e.open.length >= 2 || (e.binding && id !== null && (!named || (e.open.length === 1 ? e.open[0] !== id : !e.closed.includes(id))))) {
      // A conflict row lists the open projects plus the project the binding names, when it exists.
      expected.set(`conflict|${key}`, set([...e.open, ...(named ? [named.id] : [])]));
    } else if (e.open.length === 1 && e.binding) expected.set(`both|${key}`, set(e.open));
    else if (e.open.length === 1) expected.set(`registry-only|${key}`, set(e.open));
    else if (e.binding) expected.set(`roster-only|${key}`, set(named ? [named.id] : []));
  }
  let mismatches = 0; let compared = 0;
  const seen = new Set<string>();
  for (const r of rows) {
    if (r.class === 'malformed-key' || r.class === 'malformed-record' || r.class === 'unknown-source') continue;
    if (typeof r.conversationKey === 'string' && skipKeys.has(r.conversationKey)) continue;
    const k = r.class === 'registry-no-conversation' ? `registry-no-conversation|#${r.projects[0]?.id ?? ''}` : `${r.class}|${r.conversationKey ?? ''}`;
    compared++;
    // A row the main join emitted twice is itself a mismatch.
    if (seen.has(k)) { mismatches++; continue; }
    seen.add(k);
    const want = expected.get(k);
    const got = r.projects.map((p) => p.id).sort().join(','); // a not-comparable row expects no project at all
    if (want === undefined || want !== got) mismatches++;
  }
  for (const k of expected.keys()) if (!seen.has(k)) { mismatches++; compared++; }
  return { match: mismatches === 0, mismatches, compared, skipped };
}
