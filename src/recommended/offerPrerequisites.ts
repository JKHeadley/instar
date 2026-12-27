/**
 * The two prerequisites for a first offer.
 *
 * The migration flag: every owner on a new agent is ready from the moment it is created, since it
 * has no old declines to carry over. An existing agent gets the flag per owner only once its first
 * list is prepared, so existing agents stay out until then.
 *
 * The first result is a platform receipt or a stored app reply confirmed on an owner device.
 *
 * Both are per machine and live apart from the replicated choices. Unreadable means not yet, so
 * they can only hold an offer back.
 */
import { isAppConversationKey } from '../core/appConversationText.js';
import { markBrowserAutoInstall } from '../core/linuxBrowserProvision.js';
import fs from 'node:fs';
import path from 'node:path';


export type DeliveredFirstResult = { at: string; messageId: string } & (
  | { carrier: 'telegram' | 'slack' }
  | { carrier: 'app'; conversationKey: string; userId: string | null }
);

export function offerPrerequisitesDir(stateDir: string): string {
  return path.join(stateDir, 'state', 'offer-prerequisites');
}

function migrationFile(stateDir: string): string {
  return path.join(offerPrerequisitesDir(stateDir), 'migration-complete.json');
}

function firstResultFile(stateDir: string): string {
  return path.join(offerPrerequisitesDir(stateDir), 'first-result.json');
}

function readJson(file: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(file, 'utf-8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  } catch {
    // @silent-fallback-ok: absent or damaged reads as "not yet", which only holds an offer back
    return null;
  }
}

function writeJson(file: string, value: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}

/** True when this home holds no agent yet. A clone or restore of an existing agent carries its identity files. */
export function isBlankAgentHome(stateDir: string): boolean {
  return !['config.json', 'AGENT.md', 'soul.md'].some((file) => fs.existsSync(path.join(stateDir, file)));
}

/** With no owner named, this answers for a new agent only. */
export function isMigrationComplete(stateDir: string, owner?: string): boolean {
  const current = readJson(migrationFile(stateDir));
  if (typeof current?.newAgentAt === 'string') return true;
  const owners = current?.owners;
  return owner !== undefined && !!owners && typeof owners === 'object' && Object.prototype.hasOwnProperty.call(owners, owner);
}

export function markNewAgent(stateDir: string, now: () => Date = () => new Date()): void {
  const current = readJson(migrationFile(stateDir));
  if (typeof current?.newAgentAt === 'string') return;
  writeJson(migrationFile(stateDir), { ...current, newAgentAt: now().toISOString() });
  // Reached only for an agent being created now, so an existing agent can never gain it.
  markBrowserAutoInstall(stateDir);
}

export function markMigrationComplete(stateDir: string, owner: string, now: () => Date = () => new Date()): void {
  if (isMigrationComplete(stateDir, owner)) return;
  const current = readJson(migrationFile(stateDir));
  const owners = current?.owners && typeof current.owners === 'object' ? current.owners as Record<string, unknown> : {};
  writeJson(migrationFile(stateDir), { ...current, owners: { ...owners, [owner]: { at: now().toISOString() } } });
}

export function readDeliveredFirstResult(stateDir: string): DeliveredFirstResult | null {
  const row = readJson(firstResultFile(stateDir));
  if (!row || typeof row.at !== 'string' || typeof row.messageId !== 'string') return null;
  if (row.carrier === 'app' && row.messageId && isAppConversationKey(row.conversationKey)
      && (row.userId === null || (typeof row.userId === 'string' && row.userId))) {
    return { at: row.at, carrier: 'app', messageId: row.messageId, conversationKey: row.conversationKey, userId: row.userId };
  }
  if (row.carrier !== 'telegram' && row.carrier !== 'slack') return null;
  return { at: row.at, carrier: row.carrier, messageId: row.messageId };
}

/** Keeps the earliest. True when this call wrote it. A missing message id proves nothing, so it records nothing. */
export function recordDeliveredFirstResult(
  stateDir: string,
  carrier: 'telegram' | 'slack',
  messageId: string | number | null | undefined,
  now: () => Date = () => new Date(),
): boolean {
  if (messageId === null || messageId === undefined || messageId === '' || messageId === 0) return false;
  if (readDeliveredFirstResult(stateDir)) return false;
  writeJson(firstResultFile(stateDir), { at: now().toISOString(), carrier, messageId: String(messageId) });
  return true;
}

// Only the bound reply route writes these identifiers. A notice also has role agent.
const awaiting = (dir: string) => path.join(offerPrerequisitesDir(dir), 'awaiting-display.json');

export function rememberAppReply(dir: string, key: string, eventId: string, messageId: string): void {
  if (!isMigrationComplete(dir) || readDeliveredFirstResult(dir)) return;
  const pending = readJson(awaiting(dir)) ?? {};
  // Keep the display backlog bounded on installations whose clients never report a read.
  const ids = Object.keys(pending);
  if (ids.length >= 256) delete pending[ids[0]!];
  pending[eventId] = { key, messageId };
  writeJson(awaiting(dir), pending);
}

export function confirmAppReply(dir: string, key: string, eventId: string, messageId: string, userId: string | null): void {
  if (!isMigrationComplete(dir) || readDeliveredFirstResult(dir)) return;
  const candidate = readJson(awaiting(dir))?.[eventId] as { key?: unknown; messageId?: unknown } | undefined;
  if (candidate?.key !== key || candidate.messageId !== messageId) return;
  writeJson(firstResultFile(dir), { at: new Date().toISOString(), carrier: 'app', conversationKey: key, messageId, userId });
  writeJson(awaiting(dir), {});
}
