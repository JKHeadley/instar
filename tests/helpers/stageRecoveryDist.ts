import fs from 'node:fs';
import path from 'node:path';

/**
 * Keep the complete recovery bundle and stage its local core dependencies.
 * Include literal relative JS references even outside static imports (including
 * dynamic imports). The real slot builder still resolves and verifies the graph
 * and smoke-starts the copied runtime. Never share writable files between cases.
 */
export function stageRecoveryDist(root: string, source = process.cwd()): void {
  const recovery = path.join(root, 'dist', 'recovery');
  fs.cpSync(path.join(source, 'dist', 'recovery'), recovery, {
    recursive: true, mode: fs.constants.COPYFILE_FICLONE,
  });
  const pending = new Set([
    'scripts/recovery-entrypoint.mjs',
    'scripts/recovery-update-entrypoint.mjs',
    ...fs.readdirSync(recovery).filter(name => name.endsWith('.js')).map(name => 'dist/recovery/' + name),
  ]);
  // Iteration includes newly discovered modules. A cycle visits each path once.
  for (const file of pending) {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    for (const match of text.matchAll(/['"](\.{1,2}\/[a-zA-Z0-9_./-]+\.js)['"]/g)) {
      const relative = path.posix.join(path.posix.dirname(file), match[1]);
      if (pending.has(relative)) continue;
      if (relative.startsWith('dist/core/')) {
        const from = path.join(source, relative);
        if (!fs.lstatSync(from).isFile()) throw new Error('Expected regular core module: ' + relative);
        const target = path.join(root, relative);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.copyFileSync(from, target, fs.constants.COPYFILE_FICLONE | fs.constants.COPYFILE_EXCL);
      } else if (!relative.startsWith('dist/recovery/')) continue;
      pending.add(relative);
    }
  }
}
