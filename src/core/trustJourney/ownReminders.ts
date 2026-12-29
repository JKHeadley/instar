/**
 * Which Codex conversation made which reminder in the ChatGPT app, so a session may pause its own one.
 * A note is written only from the tool's own answer to a successful create. A missing or unreadable
 * note, another conversation or another account means: ask as before.
 */
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';

export interface ReminderOwner { thread: string; account: string }
interface Note extends ReminderOwner { id: string; at: string }

const KEPT = 500;
const ID = /^[A-Za-z0-9._:-]{1,128}$/;
const fileOf = (stateDir: string): string => path.join(stateDir, 'state', 'own-reminders.json');

export const isReminderCreate = (tool: unknown): boolean => typeof tool === 'string' && /^mcp__codex_apps__automations__?create$/.test(tool);

/** The reminder a call pauses, or null when the call does anything else as well. */
export function reminderToPause(tool: string, input: unknown): string | null {
  if (!/^mcp__codex_apps__automations__?update$/.test(tool) || !input || typeof input !== 'object' || Array.isArray(input)) return null;
  const { jawbone_id: id, is_enabled: on, ...rest } = input as Record<string, unknown>;
  return on === false && typeof id === 'string' && ID.test(id) && Object.keys(rest).length === 0 ? id : null;
}

function read(stateDir: string): Note[] {
  const rows: unknown = JSON.parse(fs.readFileSync(fileOf(stateDir), 'utf-8'));
  if (!Array.isArray(rows)) throw new Error('not a list');
  return rows as Note[];
}

/** Throws when the note cannot be written; the first note of an id stays. */
export function noteReminder(stateDir: string, id: unknown, owner: { thread: unknown; account: unknown }): void {
  const { thread, account } = owner;
  if (![id, thread, account].every((v) => typeof v === 'string' && ID.test(v))) throw new Error('incomplete');
  const rows = fs.existsSync(fileOf(stateDir)) ? read(stateDir) : [];
  if (rows.some((n) => n?.id === id)) return;
  rows.push({ id, thread, account, at: new Date().toISOString() } as Note);
  const tmp = `${fileOf(stateDir)}.${randomBytes(4).toString('hex')}.tmp`;
  fs.mkdirSync(path.dirname(tmp), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify(rows.slice(-KEPT)), { mode: 0o600 });
  fs.renameSync(tmp, fileOf(stateDir));
}

export function isOwnReminder(stateDir: string, id: string, owner: { thread: unknown; account: unknown }): boolean {
  try {
    return read(stateDir).some((n) => n?.id === id && typeof n.thread === 'string' && n.thread === owner.thread
      && typeof n.account === 'string' && n.account === owner.account);
  } catch { return false; } // @silent-fallback-ok: no readable note means the call is asked about, as before
}
