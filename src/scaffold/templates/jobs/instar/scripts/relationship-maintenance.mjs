#!/usr/bin/env node
// The gate emits neither a record nor a filename, even on a read failure.
import fs from 'node:fs';
import path from 'node:path';

function due() {
  const dir = path.join(process.env.INSTAR_STATE_DIR, 'relationships');
  if (!fs.existsSync(dir)) return false;
  const cutoff = Date.now() - 14 * 86400000;
  let unreadable = false;
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!f.isFile() || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.json$/.test(f.name)) continue;
    try {
      const row = JSON.parse(fs.readFileSync(path.join(dir, f.name), 'utf8'));
      if (row.id + '.json' !== f.name || typeof row.significance !== 'number' || !(row.significance >= 3)) continue;
      if (typeof row.lastInteraction === 'string' && Date.parse(row.lastInteraction) < cutoff) return true;
    } catch {
      unreadable = true;
    }
  }
  if (unreadable) throw new Error('Incomplete relationship scan');
  return false;
}

try {
  process.exitCode = due() ? 0 : 1;
} catch {
  console.error('The relationship check could not read all records.');
  process.exitCode = 2;
}
