import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { TsModule } from './skipRatchet.js';

// Included in the verifier fingerprint through orchestrator's static import.
const VERSION = '5.9.3';
// lib/typescript.js in the tarball verified against the npm lock integrity.
const ENTRY_SHA256 = '3ae902c92cc44dace175c0e69e13a4b0899f6983c6121d76b9ab8dd5795e7675';

/** Used before candidate installation. No caller-supplied roots, NODE_PATH or ancestor search. */
export function loadTrainParser(): { parser: TsModule; entry: string } {
  const here = fs.realpathSync(fileURLToPath(import.meta.url));
  const pkg = path.resolve(path.dirname(here), '../..');
  const roots = [path.join(pkg, 'node_modules')];
  const parent = path.dirname(pkg);
  // npm may hoist into the same installation's node_modules.
  if (path.basename(pkg) === 'instar' && path.basename(parent) === 'node_modules') roots.push(parent);
  for (const root of roots) {
    const alias = path.join(root, 'typescript');
    try {
      fs.lstatSync(alias);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') continue;
      throw err;
    }
    const dir = fs.realpathSync(alias);
    const localStore = path.join(root, '.pnpm', 'typescript@' + VERSION, 'node_modules', 'typescript');
    if (dir !== alias && dir !== localStore) throw new Error('Unexpected link in verifier parser location');
    const metadata = path.join(dir, 'package.json');
    const entry = path.join(dir, 'lib', 'typescript.js');
    for (const file of [root, dir, metadata, path.dirname(entry), entry]) {
      if (fs.realpathSync(file) !== file) throw new Error('Unexpected link in verifier parser location');
    }
    if (!fs.statSync(metadata).isFile() || !fs.statSync(entry).isFile()) throw new Error('Invalid verifier parser files');
    const manifest = JSON.parse(fs.readFileSync(metadata, 'utf8'));
    if (manifest.name !== 'typescript' || manifest.version !== VERSION || manifest.main !== './lib/typescript.js') {
      throw new Error('Unexpected verifier TypeScript package');
    }
    if (createHash('sha256').update(fs.readFileSync(entry)).digest('hex') !== ENTRY_SHA256) {
      throw new Error('Unexpected verifier parser digest');
    }
    const parser = createRequire(here)(entry) as TsModule;
    if (parser.version !== VERSION || typeof parser.createSourceFile !== 'function') throw new Error('Invalid verifier TypeScript parser');
    return { parser, entry };
  }
  throw new Error('Missing verifier TypeScript ' + VERSION);
}
