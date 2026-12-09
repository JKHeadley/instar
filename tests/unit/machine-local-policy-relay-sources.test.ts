/**
 * Source tests for docs/specs/threadline-machine-local-pairing-policy.md:
 *   - `listener-daemon.ts` and the CLI never import `enforcePairingPolicy` (only the server process
 *     writes the observation and the audit; the daemon and the CLI read through the pure
 *     `peekPairingPolicy`);
 *   - nothing in `src/threadline` opens a relay WebSocket except through `RelayClient` (the registry
 *     login in `RegistryRestClient` is the one other opener, and it carries the same required guard);
 *   - every RelayClient / ThreadlineClient construction in `src` passes the guard.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '../..');
const SRC = path.join(ROOT, 'src');
const read = (p: string) => fs.readFileSync(p, 'utf-8');
/** Comments removed, so a doc mention of a name is not an import. */
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return walk(p);
    return e.name.endsWith('.ts') ? [p] : [];
  });
}

/** Relative runtime imports of a file, resolved to .ts paths inside src. */
function relImports(file: string): string[] {
  const out: string[] = [];
  // Runtime imports only: `import type` / `export type` bring no code into the daemon process.
  const re = /(?:import|export)\s+(?!type\b)[^'"]*?from\s+['"](\.[^'"]+)['"]|import\(\s*['"](\.[^'"]+)['"]\s*\)/g;
  const src = code(file);
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const spec = m[1] ?? m[2];
    const target = path.resolve(path.dirname(file), spec).replace(/\.js$/, '.ts');
    if (fs.existsSync(target)) out.push(target);
  }
  return out;
}

function closure(entry: string): string[] {
  const seen = new Set<string>();
  const stack = [entry];
  while (stack.length) {
    const f = stack.pop()!;
    if (seen.has(f)) continue;
    seen.add(f);
    stack.push(...relImports(f));
  }
  return [...seen];
}

const POLICY_MODULE = path.join(SRC, 'threadline', 'MachineLocalPairingPolicy.ts');
const usesEnforce = (f: string) => /\benforcePairingPolicy\b/.test(code(f)) || /pairingPolicyServer(\.js)?['"]/.test(code(f));

describe('the listener daemon and the CLI never import enforcePairingPolicy', () => {
  it('listener-daemon.ts does not, directly or through anything it imports', () => {
    const daemon = path.join(SRC, 'threadline', 'listener-daemon.ts');
    expect(code(daemon)).toMatch(/\bpeekPairingPolicy\b/); // it does read the policy, purely
    const offenders = closure(daemon).filter((f) => f !== POLICY_MODULE && usesEnforce(f)).map((f) => path.relative(ROOT, f));
    expect(offenders).toEqual([]);
  });

  it('the CLI entry and its commands (other than the in-process server) do not', () => {
    const cli = [path.join(SRC, 'cli.ts'), ...walk(path.join(SRC, 'commands')).filter((f) => path.basename(f) !== 'server.ts')];
    const offenders = cli.filter((f) => fs.existsSync(f) && /\benforcePairingPolicy\b/.test(code(f))).map((f) => path.relative(ROOT, f));
    expect(offenders).toEqual([]);
  });

  it('the stdio MCP helper process reads only the pure peek', () => {
    const entry = path.join(SRC, 'threadline', 'mcp-stdio-entry.ts');
    expect(usesEnforce(entry)).toBe(false);
    expect(code(entry)).toMatch(/\bpeekPairingPolicy\b/);
  });
});

describe('relay WebSocket openers in src/threadline', () => {
  const ALLOWED = new Set([
    path.join(SRC, 'threadline', 'client', 'RelayClient.ts'),
    // The registry login authenticates on the relay under the agent's identity; it carries the same
    // required acquireAllowed guard (checked below).
    path.join(SRC, 'threadline', 'client', 'RegistryRestClient.ts'),
  ]);

  it('only RelayClient (and the guarded registry login) open a WebSocket', () => {
    const openers = walk(path.join(SRC, 'threadline')).filter((f) => /new\s+WebSocket\s*\(/.test(code(f)));
    expect(openers.filter((f) => !ALLOWED.has(f)).map((f) => path.relative(ROOT, f))).toEqual([]);
  });

  it('the registry login is guarded before it opens a socket', () => {
    const src = code(path.join(SRC, 'threadline', 'client', 'RegistryRestClient.ts'));
    expect(src).toMatch(/acquireAllowed:\s*\(\)\s*=>\s*boolean;/);
    expect(src.indexOf('if (!permitted()) throw')).toBeGreaterThan(-1);
    expect(src.indexOf('if (!permitted()) throw')).toBeLessThan(src.indexOf('new WebSocket('));
  });

  it('RelayClient requires the predicate in its constructor signature', () => {
    const src = code(path.join(SRC, 'threadline', 'client', 'RelayClient.ts'));
    expect(src).toMatch(/constructor\(config: RelayClientConfig, identity: IdentityInfo, options: RelayClientOptions\)/);
    expect(src).toMatch(/interface RelayClientOptions extends RelayAcquireGate/);
    const gate = code(path.join(SRC, 'threadline', 'client', 'relayPolicyGate.ts'));
    expect(gate).toMatch(/acquireAllowed: \(\) => boolean;/); // required, not optional
    const tlc = code(path.join(SRC, 'threadline', 'client', 'ThreadlineClient.ts'));
    // ThreadlineClientConfig: optional for SDK users, but never an always-allow default — an omitted
    // guard is replaced by the policy-backed predicate read from stateDir (behaviour is tested in
    // threadline-client-default-relay-guard.test.ts).
    expect(tlc).toMatch(/\n\s*acquireAllowed\?: \(\) => boolean;/);
    expect(tlc).toMatch(/createPolicyRelayPredicate\(\(\) => null, \(\) => peekPairingPolicy\(stateDir\)\)/);
  });

  it('every RelayClient / ThreadlineClient / RegistryRestClient built in src passes the guard', () => {
    const offenders: string[] = [];
    for (const f of walk(SRC)) {
      const src = code(f);
      const re = /new\s+(RelayClient|ThreadlineClient|RegistryRestClient)\s*\(/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(src))) {
        // The call's text up to its matching close paren.
        let depth = 0; let i = m.index + m[0].length - 1; let end = -1;
        for (; i < src.length; i++) {
          if (src[i] === '(') depth++;
          else if (src[i] === ')') { depth--; if (depth === 0) { end = i; break; } }
        }
        const call = src.slice(m.index, end + 1);
        if (!/acquireAllowed|relayAcquireGate|createPolicyRelayPredicate|acquireAllowed: this\.config\.acquireAllowed/.test(call)) {
          offenders.push(`${path.relative(ROOT, f)}: ${call.slice(0, 80)}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
