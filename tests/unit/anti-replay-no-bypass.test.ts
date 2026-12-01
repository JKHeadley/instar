/**
 * anti-replay-sender-retry §2.5 "No bypass": every machine-signed request goes
 * through signedMachineFetch (or, for the WebSocket stream relay, signRequestFor +
 * verifySequenceRefusal). A new caller of the bare signer would send requests that
 * never retry a signed sequence refusal, so the whole word `signRequest` is allowed
 * only where it is defined and where the package re-exports it.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(__dirname, '../../src');
const ALLOWED = new Set(['server/machineAuth.ts', 'index.ts']);
const TOKEN = /\bsignRequest\b/;

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|js|mjs|cjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe('anti-replay no-bypass: the bare signer has no callers in src/', () => {
  it('the token matcher catches every way of reaching the signer, and nothing else', () => {
    const caught = [
      "import { signRequest } from '../server/machineAuth.js';",
      "import { signRequest as sr } from './machineAuth.js';",
      "const { signRequest } = await import('../server/machineAuth.js');",
      'const headers = machineAuthMod.signRequest(self, key, body);',
      "export { signRequest } from './server/machineAuth.js';",
      "import { signRequest } from 'instar';",
      '// signRequest is used here',
    ];
    const ignored = [
      'signRequestHeaders: (body) => ({})',
      'const h = signRequestFor(self, key, peer, body);',
      'resignRequest()',
    ];
    for (const line of caught) expect(TOKEN.test(line), line).toBe(true);
    for (const line of ignored) expect(TOKEN.test(line), line).toBe(false);
  });

  it('the per-destination signer is used only by the helper and the WebSocket stream relay', () => {
    const FOR = /\bsignRequestFor\b/;
    const allowed = new Set(['server/machineAuth.ts', 'server/DesktopMeshStreamRelay.ts']);
    const offenders = walk(SRC)
      .map((file) => path.relative(SRC, file).split(path.sep).join('/'))
      .filter((rel) => !allowed.has(rel))
      .filter((rel) => FOR.test(fs.readFileSync(path.join(SRC, rel), 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('only machineAuth.ts and the public re-export in index.ts name it', () => {
    const offenders = walk(SRC)
      .map((file) => path.relative(SRC, file).split(path.sep).join('/'))
      .filter((rel) => !ALLOWED.has(rel))
      .filter((rel) => TOKEN.test(fs.readFileSync(path.join(SRC, rel), 'utf8')));
    expect(offenders).toEqual([]);
  });
});
