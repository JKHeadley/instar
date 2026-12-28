/**
 * Project Momentum: find a running Codex session's current rollout (CMT-2416, spec §6), read-only.
 *
 * The inbound delivery store records which rollout each delivery to a Codex session was bound to. This opens that
 * store's database READ-ONLY (it never writes, migrates or locks it for writing) and returns the rollout of the
 * conversation's newest delivery to this session: `incarnation` is the session's tmux name, and the binding must
 * have been touched since the session started (the delivery that spawned it may be created just before the start).
 * The newest row (highest ordinal) wins over an older one a sweep touched later; the store has an index in that order. A missing or unreadable database is null:
 * no Codex turn ends for that session, never an error.
 */
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import type { Database as BetterSqliteDatabase } from 'better-sqlite3';
import { registerSqliteHandle } from './SqliteRegistry.js';

export class MomentumRolloutLookup {
  private db: BetterSqliteDatabase | null = null;
  private unregisterSqlite: (() => void) | null = null;
  constructor(private readonly stateDir: string) {}

  private open(): BetterSqliteDatabase | null {
    if (this.db) return this.db;
    const p = path.join(this.stateDir, 'state', 'inbound-delivery.sqlite');
    if (!fs.existsSync(p)) return null;
    try {
      this.db = new Database(p, { readonly: true, fileMustExist: true });
      this.db.pragma('busy_timeout = 500');
      this.unregisterSqlite = registerSqliteHandle(() => this.close());
    } catch {
      this.close(); // @silent-fallback-ok: with no rollout database the existing stopgap still covers the project
    }
    return this.db;
  }

  latestRolloutPath(conversationId: string, sinceMs: number, incarnation: string): string | null {
    const db = this.open();
    if (!db) return null;
    try {
      const r = db.prepare(`SELECT rollout_path FROM inbound_delivery WHERE conversation_id = ? AND incarnation = ? AND rollout_path IS NOT NULL
        AND updated_at >= ? ORDER BY ordinal DESC LIMIT 1`).get(conversationId, incarnation, sinceMs) as { rollout_path?: unknown } | undefined;
      return typeof r?.rollout_path === 'string' && path.isAbsolute(r.rollout_path) ? r.rollout_path : null;
    } catch {
      return null; // @silent-fallback-ok: a schema it doesn't recognise, or a busy database, is "no rollout this poll"
    }
  }

  close(): void {
    this.unregisterSqlite?.();
    this.unregisterSqlite = null;
    const db = this.db;
    this.db = null;
    try { db?.close(); } catch { /* @silent-fallback-ok: best-effort teardown */ }
  }
}
