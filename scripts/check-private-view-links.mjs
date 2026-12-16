// safe-git-allow: read-only staged diff. Never print the patch or its credentials.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

// Inspect additions, including copies and renames, without blocking unrelated
// edits to a file with historical links. Git compares the index with HEAD.
const diff = spawn('git', [
  'diff', '--cached', '--no-color', '--no-ext-diff', '--no-textconv',
  '--no-renames', '--text', '--unified=0', '--output-indicator-new=+', '--',
], { stdio: ['ignore', 'pipe', 'ignore'] });
const done = new Promise(resolve => {
  diff.once('error', () => resolve(false));
  diff.once('close', code => resolve(code === 0));
});
let blocked = false;
for await (const line of createInterface({ input: diff.stdout })) {
  if (!line.startsWith('+')) continue;
  const text = line.replaceAll('\\/', '/').replaceAll('&amp;', '&');
  if (/\/view\/[^?\s#]+\?(?:[^\s#]*&)?sig=[a-f0-9]{16,}/i.test(text)) blocked = true;
}
if (!(await done)) {
  console.error('Could not check staged files for private view links.');
  process.exitCode = 2;
} else if (blocked) {
  console.error('A staged line contains a signed private view link. Remove the link before committing.');
  process.exitCode = 1;
}
