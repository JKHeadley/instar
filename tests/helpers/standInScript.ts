import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const SHELL_LINE = /^#!(\/bin\/(?:ba)?sh|\/usr\/bin\/env bash)$/;

/**
 * Write a shell stand-in (a fake tmux, curl, ...) that a test starts by its own path.
 *
 * macOS scans every NEW executable file at its first start: about 0.2 s each, in one queue for the
 * whole machine, so twelve tests doing it at once wait up to 2.6 s (measured 2026-12-23). A hard link
 * to a file that was started before is not scanned again. So `file` is a hard link to one common
 * script per shell, which reads the test's own text from `<file>.body`.
 *
 * `$0`, the arguments, stdin and the exit code are the same as for a plain script. Not for tests that
 * check, copy or move the stand-in itself: `file` holds the common text, and BASH_SOURCE names the body.
 * Call this again to change the text; the common script is read-only, so a direct write to `file` fails.
 */
export function writeStandInScript(file: string, text: string): string {
  const shell = text.split('\n', 1)[0];
  if (!SHELL_LINE.test(shell)) throw new Error(`stand-in needs a plain sh or bash first line, got: ${shell}`);
  fs.writeFileSync(`${file}.body`, text);
  if (fs.existsSync(file)) remove(file); // a new one may lie in dist/native, where the funnel deletes nothing
  fs.linkSync(commonScript(shell), file);
  return file;
}

const remove = (file: string) => SafeFsExecutor.safeRmSync(file, { force: true, operation: 'tests/helpers/standInScript.ts' });

function commonScript(shell: string): string {
  const text = `${shell}\n. "$0.body"\n`;
  const uid = process.getuid?.() ?? 0;
  const common = path.join(os.tmpdir(), `stand-in-${uid}-${createHash('sha256').update(text).digest('hex').slice(0, 16)}`);
  if (!fs.existsSync(common)) {
    // Finished under a private name first: a parallel worker never links a half-written file.
    const own = `${common}.${process.pid}`;
    fs.writeFileSync(own, text, { mode: 0o555 });
    try {
      fs.linkSync(own, common);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
    }
    remove(own);
  }
  if (fs.readFileSync(common, 'utf8') !== text) throw new Error(`common stand-in was changed: ${common}`);
  return common;
}
