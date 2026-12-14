/**
 * The watchdog repairs an agent with that agent's own node, not the first system node it finds.
 * A system node can differ from the server's, and some Node releases refuse the restore helper's
 * folder copy that the server's own release allows (seen 14 Dec on one machine). The two shell
 * functions are taken from the shipped script and run on throwaway folders.
 */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const script = fs.readFileSync(path.resolve('src/templates/scripts/instar-watchdog.sh'), 'utf8');
function fn(name: string): string {
  const start = script.indexOf(`${name}() {`);
  expect(start, `${name} is in the watchdog script`).toBeGreaterThan(-1);
  return script.slice(start, script.indexOf('\n}\n', start) + 3);
}
const FNS = `${fn('record_last_good_node')}\n${fn('agent_node')}\nresolve_node(){ echo SYSTEM; }\n`;

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/watchdog-agent-node.test.ts:cleanup' });
});
function stateDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'watchdog-agent-node-'));
  dirs.push(dir);
  const sd = path.join(dir, 'home', '.instar');
  fs.mkdirSync(path.join(sd, 'bin'), { recursive: true });
  return sd;
}
// The watchdog's own state folder, beside (not inside) the agent's home.
const healDir = (sd: string) => path.join(sd, '..', '..', 'watchdog-state');
function sh(code: string, sd: string, env: Record<string, string> = {}): string {
  const env0: Record<string, string> = { ...process.env as Record<string, string>, ...env };
  if (!('INSTAR_WATCHDOG_NODE_BIN' in env)) delete env0.INSTAR_WATCHDOG_NODE_BIN;
  env0.HEAL_STATE_DIR = healDir(sd);
  const r = spawnSync('bash', ['-c', `${FNS}\n${code}`, 'test', sd, 'ai.instar.a'], { encoding: 'utf8', env: env0, timeout: 10_000 });
  expect(r.status, r.stderr).toBe(0);
  return r.stdout.trim();
}
const link = (sd: string) => path.join(sd, 'bin', 'node');
const lastGood = (sd: string) => path.join(healDir(sd), 'ai.instar.a.last-good-node');

describe('watchdog repairs with the agent\'s own node', () => {
  it('uses the agent\'s node link while it runs', () => {
    const sd = stateDir();
    fs.symlinkSync(process.execPath, link(sd));
    expect(sh('agent_node "$1" "$2"', sd)).toBe(link(sd));
  });

  it('records the link\'s absolute target on a healthy pass, and uses it once the link breaks', () => {
    const sd = stateDir();
    fs.symlinkSync(process.execPath, link(sd));
    sh('record_last_good_node "$1" "$2"', sd);
    expect(fs.readFileSync(lastGood(sd), 'utf8').trim()).toBe(process.execPath);
    SafeFsExecutor.safeUnlinkSync(link(sd), { operation: 'tests/unit/watchdog-agent-node.test.ts:break-link' });
    fs.symlinkSync('/nonexistent/node', link(sd));
    expect(sh('agent_node "$1" "$2"', sd)).toBe(process.execPath);
  });

  it('falls back to the machine list only when neither the link nor a recorded node runs', () => {
    const sd = stateDir();
    fs.symlinkSync('/nonexistent/node', link(sd));
    expect(sh('agent_node "$1" "$2"', sd)).toBe('SYSTEM');
    fs.mkdirSync(healDir(sd), { recursive: true });
    fs.writeFileSync(lastGood(sd), '/nonexistent/other-node\n');
    expect(sh('agent_node "$1" "$2"', sd)).toBe('SYSTEM');
  });

  it('writes nothing into the agent\'s home: the record lives in the watchdog\'s own state', () => {
    const sd = stateDir();
    fs.symlinkSync(process.execPath, link(sd));
    const before = fs.readdirSync(path.join(sd, 'bin')).sort();
    sh('record_last_good_node "$1" "$2"', sd);
    expect(fs.readdirSync(path.join(sd, 'bin')).sort()).toEqual(before);
    expect(fs.readdirSync(sd)).toEqual(['bin']);
    expect(fs.existsSync(lastGood(sd))).toBe(true);
  });

  it('never records a relative link target', () => {
    const sd = stateDir();
    fs.symlinkSync('../../some-node', link(sd));
    sh('record_last_good_node "$1" "$2"', sd);
    expect(fs.existsSync(lastGood(sd))).toBe(false);
  });

  it('the explicit override still wins', () => {
    const sd = stateDir();
    fs.symlinkSync('/nonexistent/node', link(sd));
    expect(sh('agent_node "$1" "$2"', sd, { INSTAR_WATCHDOG_NODE_BIN: process.execPath })).toBe(process.execPath);
  });

  it('the restore and the relink both ask agent_node, and a healthy pass records the node', () => {
    expect(script).toContain('node_bin=$(agent_node "$state_dir" "$label" || true)');
    expect(script).toContain('node_path=$(agent_node "$state_dir" "$label" || true)');
    expect(script).toMatch(/Truly healthy[^\n]*\n\s*record_last_good_node "\$project_dir\/\.instar" "\$label"/);
  });
});
