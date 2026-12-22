/** Only these three fields may leave the booked worker. The coordinator
 * echoes them inside the signed request. Paths always come from local state. */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Inventory } from './inventory.js';

export const meshFailover = 'tests/integration/mesh-failover-2server.test.ts';

/** The two-server failover test belongs on the Mini whenever this tree has it.
 * Preserve the booked list for digest checks and let the partition reject stale
 * or duplicate configuration. Only the effective manifest adds this file. */
export function rentalMacFiles(inventory: Inventory, configured: readonly string[]): string[] {
  const files = [...configured];
  if (inventory.byLane.integration.includes(meshFailover) && !files.includes(meshFailover)) files.push(meshFailover);
  return files;
}

export interface RentalBooking {
  generation: number;
  untilMs: number;
  bookingDigest: string;
}

type LocalRentalBooking = RentalBooking & {
  controller: string;
  macFiles: string[];
  bookingPath: string;
  stateDir: string;
};

export function publicRentalBooking({ generation, untilMs, bookingDigest }: RentalBooking): RentalBooking {
  return { generation, untilMs, bookingDigest };
}

function validWindow(generation: unknown, untilMs: unknown, now: number): boolean {
  return Number.isSafeInteger(now) && now >= 0 && typeof generation === 'number'
    && Number.isSafeInteger(generation) && generation >= 0 && typeof untilMs === 'number'
    && Number.isSafeInteger(untilMs) && untilMs > now;
}

export function parseRentalBooking(value: unknown, now = Date.now()): RentalBooking | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const b = value as RentalBooking;
  if (Object.keys(b).sort().join(',') !== 'bookingDigest,generation,untilMs'
    || !validWindow(b.generation, b.untilMs, now)
    || typeof b.bookingDigest !== 'string' || !/^[0-9a-f]{64}$/.test(b.bookingDigest)) return null;
  return publicRentalBooking(b);
}

function validTestPath(file: unknown): file is string {
  return typeof file === 'string' && file.length <= 1024 && file.startsWith('tests/')
    && !/[\\\x00-\x1f\x7f]/.test(file) && file.split('/').every(s => !!s && s !== '.' && s !== '..');
}

/** Read a private booking under the same state root as the peer service.
 * The runner checks the raw file digest again during the entire assignment. */
export function readRentalBooking(stateDir: string, now: number): LocalRentalBooking | null {
  try {
    if (!path.isAbsolute(stateDir) || !process.getuid) return null;
    const uid = process.getuid();
    const dir = path.join(stateDir, 'state', 'local-verify');
    const bookingPath = path.join(dir, 'rental-booking.json');
    for (const folder of [stateDir, path.join(stateDir, 'state'), dir]) {
      const st = fs.lstatSync(folder);
      if (!st.isDirectory() || st.uid !== uid || (st.mode & 0o022)) return null;
    }
    const fd = fs.openSync(bookingPath, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    try {
      const st = fs.fstatSync(fd);
      if (!st.isFile() || st.uid !== uid || (st.mode & 0o077) || st.nlink !== 1 || st.size < 1 || st.size > 2 ** 20) return null;
      const bytes = Buffer.alloc(st.size + 1);
      if (fs.readSync(fd, bytes, 0, bytes.length, 0) !== st.size) return null;
      const raw = bytes.subarray(0, st.size);
      const b = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw));
      if (!b || Object.keys(b).sort().join(',') !== 'controller,generation,macFiles,untilMs,v' || b.v !== 1
        || !validWindow(b.generation, b.untilMs, now)
        || !Array.isArray(b.macFiles) || !b.macFiles.length || !b.macFiles.every(validTestPath)
        || new Set(b.macFiles).size !== b.macFiles.length
        || typeof b.controller !== 'string' || !path.isAbsolute(b.controller)
        || fs.realpathSync(b.controller) !== b.controller) return null;
      const controller = fs.lstatSync(b.controller);
      if (!controller.isFile() || (controller.uid !== uid && controller.uid !== 0)
        || (controller.mode & 0o6022)) return null;
      fs.accessSync(b.controller, fs.constants.X_OK);
      return { stateDir: dir, bookingPath, bookingDigest: createHash('sha256').update(raw).digest('hex'),
        generation: b.generation, untilMs: b.untilMs, controller: b.controller, macFiles: b.macFiles };
    } finally { fs.closeSync(fd); }
  } catch { return null; } // @silent-fallback-ok: unreadable local state grants no rental
}
