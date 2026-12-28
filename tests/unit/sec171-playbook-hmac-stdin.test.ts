/**
 * SEC-171: playbook-hmac.py stored its HMAC key with `security add-generic-password ... -w <key>`, putting
 * the key in process arguments that `ps` shows to every account on the Mac. It now sends the command to
 * `security -i` on standard input (the SEC-155 approach), hex-encoded behind -X, with the 4096-byte line
 * guard. The real store_key runs here with subprocess.run replaced by a recorder (no keychain is touched).
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SCRIPT = path.join(process.cwd(), 'playbook-scripts', 'playbook-hmac.py');

function runPy(body: string): { status: number | null; stdout: string; stderr: string } {
  const harness = `
import importlib.util, json, sys, tempfile, os, contextlib, io
spec = importlib.util.spec_from_file_location("ph", ${JSON.stringify(SCRIPT)})
ph = importlib.util.module_from_spec(spec); spec.loader.exec_module(ph)
tmp = tempfile.TemporaryDirectory()
ph.KEY_VERSION_FILE = os.path.join(tmp.name, "versions.json")
target = os.path.join(tmp.name, "fixture.keychain-db")
open(target, "wb").close()
calls = []
stored = False
collision = False
occupied = set()
confirm = True
readable = True
default = True
class R:
    def __init__(self, rc): self.returncode = rc; self.stdout = ""; self.stderr = "simulated"
def fake_run(cmd, **kw):
    global stored
    line = kw.get("input") or ""
    calls.append({"op": cmd[1], "named": line.endswith(' "' + target + '"\\n'), "private": '-T ""' in line,
                  "stdin": ("-X " + chr(34) + ("ab"*32).encode().hex() + chr(34)) in line,
                  "inArgs": ("ab"*32) in " ".join(cmd), "targeted": cmd[-1] == target})
    r = R(0)
    if cmd[1] == 'default-keychain':
        r.stdout = '    "' + target + '"' if default else ''
    elif cmd[1] == 'find-generic-password':
        if '-w' in cmd:
            assert kw.get("timeout") is None
            r.returncode = 0 if readable else 36
            r.stdout = "ab"*32 if readable else ""
        elif not collision and cmd[cmd.index("-a")+1] not in occupied and not (stored and confirm):
            r.returncode = 44
    elif cmd[1] == '-i':
        r.returncode = FAKE_RC
        stored = not FAKE_RC
    else:
        r.returncode = 1
    return r
ph.subprocess.run = fake_run
${body}
print(json.dumps(calls))
`;
  const r = spawnSync('python3', ['-I', '-B', '-c', harness], { encoding: 'utf8', timeout: 20_000 });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

const KEY = 'ab'.repeat(32); // a 32-byte key as hex, what generate_key() returns

describe('playbook-hmac.py store_key (SEC-171)', () => {
  it('sends the add on standard input to `security -i`; the key is never an argument', () => {
    const r = runPy(`FAKE_RC = 0\nph.store_key(${JSON.stringify(KEY)}, 3)`);
    expect(r.status, r.stderr).toBe(0);
    const calls = JSON.parse(r.stdout.trim()) as Array<Record<string, unknown>>;
    expect(calls.map(c => c.op)).toEqual(['default-keychain', 'find-generic-password', '-i', 'find-generic-password']);
    expect(calls[2]).toMatchObject({ named: true, private: true, stdin: true });
    expect(calls[3].targeted).toBe(true);
    expect(calls.every(c => !c.inArgs)).toBe(true);
  });

  it('keeps the prior version on a collision, missing default or failed confirmation', () => {
    for (const scenario of ['collision = True', 'default = False', 'os.unlink(target)', 'confirm = False']) {
      const r = runPy(`FAKE_RC = 0
ph._set_key_version(1)
${scenario}
sys.argv = ["test", "rotate"]
try:
    ph.main()
except SystemExit as e:
    assert e.code
else:
    raise AssertionError()
assert ph._get_current_key_version() == 1
assert not any(c['op'] == 'delete-generic-password' for c in calls)
assert stored == (not confirm)`);
      expect(r.status, r.stderr).toBe(0);
    }
  });

  it('skips an unconfirmed version on rotation and never replaces an existing initial key', () => {
    const r = runPy(`FAKE_RC = 0
collision = True
sys.argv = ["test", "init"]
try: ph.main()
except SystemExit as e: assert e.code
else: raise AssertionError()
assert not stored
collision = False
ph._set_key_version(1)
occupied.add(ph.KEYCHAIN_ACCOUNT_PREFIX+"2")
sys.argv = ["test", "rotate"]
with contextlib.redirect_stdout(io.StringIO()): ph.main()
assert ph._get_current_key_version() == 3`);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stderr).toContain('Restore the version record');
  });

  it('restores the prior version only if the first actual key read fails', () => {
    const r = runPy(`FAKE_RC = 0
ph._set_key_version(1)
sys.argv = ["test", "rotate"]
with contextlib.redirect_stdout(io.StringIO()): ph.main()
assert ph._get_current_key_version() == 2
readable = False
try: ph.get_key()
except SystemExit as e: assert e.code == 1
assert ph._get_current_key_version() == 1
stored = False
with contextlib.redirect_stdout(io.StringIO()): ph.main()
assert ph._get_current_key_version() == 3
readable = True
assert len(ph.get_key()) == 32
readable = False
try: ph.get_key()
except SystemExit as e: assert e.code == 1
assert ph._get_current_key_version() == 3`);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stderr).toContain('restored the previous version');
  });

  it('a failed write still fails the command', () => {
    const r = runPy(`FAKE_RC = 45\ntry:\n    ph.store_key(${JSON.stringify(KEY)}, 1)\nexcept SystemExit as e:\n    print("EXIT", e.code, file=sys.stderr)`);
    expect(r.stderr).toContain('Error storing key');
    expect(r.stderr).not.toContain('simulated');
    expect(r.stderr).toContain('EXIT 1');
  });

  it('refuses a line too long for `security -i` to read whole, before running it', () => {
    const r = runPy(`FAKE_RC = 0\ntry:\n    ph.store_key("c" * 2100, 1)\nexcept SystemExit as e:\n    print("EXIT", e.code, file=sys.stderr)`);
    expect(r.stderr).toContain('key too long for a safe stdin write');
    expect(r.stderr).toContain('EXIT 1');
    const calls = JSON.parse(r.stdout.trim()) as Array<{ op: string }>;
    expect(calls.every(c => c.op !== '-i' && c.op !== 'delete-generic-password')).toBe(true);
  });

  it('refuses a name that cannot be quoted safely', () => {
    const r = runPy(`FAKE_RC = 0\nfor bad in ['a"b', 'a\\\\b', 'a$b', 'a\`b', 'a\\nb', '']:\n    try:\n        ph._keychain_add_line("s", bad, "x", target)\n        print("ACCEPTED", repr(bad), file=sys.stderr)\n    except ValueError:\n        pass`);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stderr).not.toContain('ACCEPTED');
  });
});
