// safe-fs-allow: isolated test package removed in finally.
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('the built train verifier reads its production parser without executing candidate or ancestor packages', () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'train-parser-')));
  const prefix = path.join(tmp, 'install/node_modules');
  const pkg = path.join(prefix, 'instar');
  const dist = path.join(pkg, 'dist/localVerify');
  const cwd = path.join(tmp, 'candidate');
  const marker = path.join(tmp, 'touched');
  const root = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  const source = path.dirname(createRequire(import.meta.url).resolve('typescript/package.json'));
  const probe = () => execFileSync(process.execPath, ['--input-type=module', '-e', `
    import {pathToFileURL} from 'node:url';
    const {loadTrainParser}=await import(pathToFileURL(process.argv[1]));
    const {entry, parser}=loadTrainParser();
    console.log(JSON.stringify([entry,parser.version]));
  `, path.join(dist, 'trainParser.js')], { cwd, encoding: 'utf8', stdio: 'pipe', timeout: 10000 });
  try {
    expect(root.dependencies.typescript).toBe('5.9.3');
    expect(root.devDependencies.typescript).toBeUndefined();
    fs.mkdirSync(dist, { recursive: true });
    fs.copyFileSync('dist/localVerify/trainParser.js', path.join(dist, 'trainParser.js'));
    fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ type: 'module' }));
    for (const dir of [cwd, tmp]) {
      const fake = path.join(dir, 'node_modules/typescript/lib');
      fs.mkdirSync(fake, { recursive: true });
      fs.writeFileSync(path.join(fake, '../package.json'), JSON.stringify({ name: 'typescript', version: '5.9.3', main: './lib/typescript.js' }));
      fs.writeFileSync(path.join(fake, 'typescript.js'), `require('fs').writeFileSync(${JSON.stringify(marker)},'bad'); throw Error('candidate');`);
    }
    expect(probe).toThrow(/Missing verifier TypeScript/);
    const dir = path.join(prefix, 'typescript');
    fs.mkdirSync(path.join(dir, 'lib'), { recursive: true });
    const meta = path.join(dir, 'package.json');
    const entry = path.join(dir, 'lib/typescript.js');
    fs.copyFileSync(path.join(source, 'package.json'), meta);
    fs.copyFileSync(path.join(source, 'lib/typescript.js'), entry);
    expect(JSON.parse(probe())).toEqual([entry, '5.9.3']);
    const nested = path.join(pkg, 'node_modules/typescript');
    fs.mkdirSync(path.dirname(nested), { recursive: true });
    fs.renameSync(dir, nested);
    expect(JSON.parse(probe())).toEqual([path.join(nested, 'lib/typescript.js'), '5.9.3']);
    const metadata = path.join(nested, 'package.json');
    fs.writeFileSync(metadata, JSON.stringify({ name: 'typescript', version: '5.9.2', main: './lib/typescript.js' }));
    expect(probe).toThrow(/Unexpected verifier TypeScript/);
    for (const rel of ['package.json', 'lib/typescript.js']) {
      const target = path.join(nested, rel);
      SafeFsExecutor.safeUnlinkSync(target, { operation: 'train-parser-test-replace-fixture' });
      fs.symlinkSync(path.join(cwd, 'node_modules/typescript', rel), target);
      expect(probe).toThrow(/Unexpected link/);
      SafeFsExecutor.safeUnlinkSync(target, { operation: 'train-parser-test-replace-fixture' });
      fs.copyFileSync(path.join(source, rel), target);
    }
    const store = path.join(pkg, 'node_modules/.pnpm/typescript@5.9.3/node_modules/typescript');
    fs.mkdirSync(path.dirname(store), { recursive: true });
    fs.renameSync(nested, store);
    fs.symlinkSync(store, nested, 'dir');
    expect(JSON.parse(probe())).toEqual([path.join(store, 'lib/typescript.js'), '5.9.3']);
    fs.copyFileSync(path.join(cwd, 'node_modules/typescript/lib/typescript.js'), path.join(store, 'lib/typescript.js'));
    expect(probe).toThrow(/Unexpected verifier parser digest/);
    expect(fs.existsSync(marker)).toBe(false);
  } finally {
    SafeFsExecutor.safeRmSync(tmp, { force: true, recursive: true, operation: 'train-parser-test-e2e-cleanup' });
  }
}, 30000);
