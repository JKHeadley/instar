import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

it('reports the dispatcher verdict for a stored gap inside the spacing limit', () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gap-cli-')));
  try {
    const policy = { bookerSession: 'booker', chiefSession: 'chief' };
    fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ monitoring: { localVerify: { plannedGaps: policy } } }));
    const messages = path.join(dir, 'messages', 'store');
    fs.mkdirSync(messages, { recursive: true });
    function cli(...args: string[]) {
      const run = spawnSync(process.execPath, ['scripts/local-verify-book-gap.mjs', ...args, '--state-dir', dir], { encoding: 'utf8' });
      expect(run.error).toBeUndefined();
      expect(run.stdout, run.stderr).not.toBe('');
      return { exit: run.status, ...JSON.parse(run.stdout) };
    }
    const start = Date.now() + 3600000;
    function book(id: string, offset: number, ...extra: string[]) {
      const iso = (minutes: number) => new Date(start + minutes * 60000).toISOString();
      const body = `BOOK ${id}\nWindow on m_peer1 from ${iso(offset)} to ${iso(offset + 5)}, drain from ${iso(offset)}.`;
      fs.writeFileSync(path.join(messages, id + '.json'), JSON.stringify({
        message: { id, from: { session: 'booker', machine: 'm_peer1' }, body }, delivery: { phase: 'delivered' },
      }));
      return cli('book', '--id', id, '--machine', 'm_peer1', '--approval', id, '--start', iso(offset),
        '--duration', '5', '--duration-source', 'fixture', '--purpose', 'test', '--drain-from', iso(offset),
        '--drain-basis', 'fixture', ...extra);
    }
    expect(book('PG-first', 0)).toMatchObject({ exit: 0, ok: true, binding: { binding: true } });
    const second = book('PG-next', 10, '--chief-basis', 'unresolved');
    const reason = 'too-soon-after-own-gap';
    expect(cli('list').ignored).toContainEqual(expect.objectContaining({ id: 'PG-next', reason }));
    expect(second).toMatchObject({ exit: 1, ok: false, stored: true, reason: 'not-binding',
      gap: { id: 'PG-next' }, binding: { binding: false, reason } });
    expect(book('PG-next', 10)).toMatchObject({ exit: 1, ok: false, reason: 'duplicate-id' });
  } finally {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'local-verify-book-gap-cli.test.ts' });
  }
});
