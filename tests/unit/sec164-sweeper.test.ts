/**
 * SEC-164 part 1 slice 1d: the session-record and log sweeper (§3.1–§3.3, §4.1–§4.4, §5, §6).
 * Fake keys are built at run time so no key-shaped literal sits in the source.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import Database from 'better-sqlite3';
import {
  sweepFile, listSweepTargets, makeYielder, neverTouchIdentities, plainReplacement, reapplyIntent, encodedProjectName,
  firstPassBytesPerMinute, type PassDeps, type SweepTarget, type WriteIntent,
} from '../../src/core/credentialSweeper.js';
import { CredentialSweepRunner } from '../../src/core/credentialSweepRunner.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { CREDENTIAL_REMOVED_MARKER } from '../../src/messaging/outbound-credential-guard.js';
// Static import: loading routes takes more than the push config's 10 s per-test limit when cold, so load it while collecting.
import { PATCHABLE_CONFIG_KEYS } from '../../src/server/routes.js';

const gh = 'ghp_' + 'x'.repeat(36);
const pem = '-----BEGIN PRIVATE KEY-----\n' + 'A'.repeat(64) + '\n' + 'B'.repeat(64) + '\n-----END PRIVATE KEY-----';
let root: string;
let projectDir: string;
let stateDir: string;
const intents: WriteIntent[] = [];

function deps(over: Partial<PassDeps> = {}): PassDeps {
  return {
    apply: true, own: null, neverTouch: new Set(), now: () => Date.now(), budget: 64 * 1024 * 1024,
    recordIntent: (i) => { intents.push(i); }, clearIntent: (i) => { const k = intents.indexOf(i); if (k >= 0) intents.splice(k, 1); },
    ...over,
  };
}
const t = (p: string, jsonl = p.endsWith('.jsonl')): SweepTarget => ({ path: p, rootClass: 'logs', jsonl });

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'sec164-sweep-'));
  projectDir = path.join(root, 'agent');
  stateDir = path.join(projectDir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  intents.length = 0;
});
afterEach(() => { SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/sec164-sweeper.test.ts' }); });

describe('SEC-164 1d: sweepFile', () => {
  it('masks a key inside a JSONL value at the same length, and the line re-reads with the same keys', () => {
    const f = path.join(stateDir, 'logs', 'a.jsonl');
    const line = JSON.stringify({ type: 'tool_result', out: `token ${gh} end` }) + '\n';
    fs.writeFileSync(f, line);
    const before = fs.statSync(f).size;
    const r = sweepFile(t(f), null, 'rev1', 'on', deps());
    expect(r.result.masked).toBe(1);
    const after = fs.readFileSync(f, 'utf8');
    expect(fs.statSync(f).size).toBe(before);
    expect(after).not.toContain(gh);
    expect(Object.keys(JSON.parse(after))).toEqual(['type', 'out']);
    expect(r.state!.checkedThrough).toBe(before);
    expect(r.state!.maskedThrough).toBe(before);
    expect(intents).toEqual([]); // every intent cleared after its write
  });

  it('the dry run records the match and writes nothing', () => {
    const f = path.join(stateDir, 'logs', 'a.jsonl');
    const line = JSON.stringify({ out: gh }) + '\n';
    fs.writeFileSync(f, line);
    const r = sweepFile(t(f), null, 'rev1', 'dry-run', deps({ apply: false }));
    expect(r.result.masked).toBe(1);
    expect(fs.readFileSync(f, 'utf8')).toBe(line);
    expect(r.state!.checkedThrough).toBe(line.length);
    expect(r.state!.maskedThrough).toBe(0);
  });

  it('switching into masking checks the file again from its masked-through mark', () => {
    const f = path.join(stateDir, 'logs', 'a.jsonl');
    fs.writeFileSync(f, JSON.stringify({ out: gh }) + '\n');
    const dry = sweepFile(t(f), null, 'rev1', 'dry-run', deps({ apply: false }));
    const on = sweepFile(t(f), dry.state, 'rev1', 'on', deps());
    expect(on.result.masked).toBe(1);
    expect(fs.readFileSync(f, 'utf8')).not.toContain(gh);
  });

  it('a new detector revision checks the file again from the start', () => {
    const f = path.join(stateDir, 'logs', 'a.log');
    fs.writeFileSync(f, 'clean line\n');
    const first = sweepFile(t(f), null, 'rev1', 'on', deps());
    const again = sweepFile(t(f), first.state, 'rev2', 'on', deps());
    expect(again.result.bytesRead).toBe('clean line\n'.length);
  });

  it('holds back a partial last line until it ends, and scans it once the file is idle', () => {
    const f = path.join(stateDir, 'logs', 'a.log');
    fs.writeFileSync(f, `done line\npartial ${gh}`);
    const r1 = sweepFile(t(f), null, 'rev1', 'on', deps());
    expect(r1.state!.checkedThrough).toBe('done line\n'.length);
    expect(fs.readFileSync(f, 'utf8')).toContain(gh);
    const later = sweepFile(t(f), r1.state, 'rev1', 'on', deps({ now: () => Date.now() + 61_000 }));
    expect(later.result.masked).toBe(1);
    expect(fs.readFileSync(f, 'utf8')).not.toContain(gh);
  });

  it('masks a PEM block in a plain-text log, keeping its line endings and the file size', () => {
    const f = path.join(stateDir, 'logs', 'a.err');
    const text = `before\n${pem}\nafter\n`;
    fs.writeFileSync(f, text);
    sweepFile(t(f, false), null, 'rev1', 'on', deps());
    const out = fs.readFileSync(f, 'utf8');
    expect(out.length).toBe(text.length);
    expect(out.split('\n').length).toBe(text.split('\n').length);
    expect(out).not.toContain('A'.repeat(64));
    expect(out.startsWith('before\n')).toBe(true);
    expect(out.endsWith('\nafter\n')).toBe(true);
  });

  it('holds a PEM block whose END has not arrived yet, then masks it whole', () => {
    const f = path.join(stateDir, 'logs', 'a.err');
    const head = 'x\n-----BEGIN PRIVATE KEY-----\n' + 'A'.repeat(64) + '\n';
    fs.writeFileSync(f, head);
    const r1 = sweepFile(t(f, false), null, 'rev1', 'on', deps());
    expect(r1.state!.checkedThrough).toBe(2);
    fs.appendFileSync(f, 'B'.repeat(64) + '\n-----END PRIVATE KEY-----\n');
    sweepFile(t(f, false), r1.state, 'rev1', 'on', deps());
    expect(fs.readFileSync(f, 'utf8')).not.toContain('A'.repeat(64));
  });

  it('refuses a symbolic link, a file with a second hard link, and the never-touch set', () => {
    const real = path.join(stateDir, 'logs', 'real.log');
    fs.writeFileSync(real, `${gh}\n`);
    const link = path.join(stateDir, 'logs', 'link.log');
    fs.symlinkSync(real, link);
    expect(sweepFile(t(link), null, 'r', 'on', deps()).result.skipped).toBe('linked');
    const hard = path.join(stateDir, 'logs', 'hard.log');
    fs.linkSync(real, hard);
    expect(sweepFile(t(real), null, 'r', 'on', deps()).result.skipped).toBe('linked');
    SafeFsExecutor.safeUnlinkSync(hard, { operation: 'tests/unit/sec164-sweeper.test.ts' });
    const cfg = path.join(stateDir, 'config.json');
    fs.writeFileSync(cfg, JSON.stringify({ token: gh }));
    const ids = neverTouchIdentities(projectDir, stateDir);
    expect(sweepFile(t(cfg), null, 'r', 'on', deps({ neverTouch: ids })).result.skipped).toBe('never-touch');
    expect(fs.readFileSync(cfg, 'utf8')).toContain(gh);
  });

  it('a file that changes between the read and the write is left for the next pass', () => {
    const f = path.join(stateDir, 'logs', 'a.log');
    fs.writeFileSync(f, `${gh}\n`);
    const r = sweepFile(t(f), null, 'r', 'on', deps({
      recordIntent: () => { fs.writeFileSync(f, 'replaced!' + ' '.repeat(40) + '\n'); },
    }));
    expect(['changed-during-write', undefined]).toContain(r.result.skipped);
    expect(fs.readFileSync(f, 'utf8')).not.toContain(gh.slice(4));
  });

  it('a short plain span becomes stars, a long one the marker, and line endings stay', () => {
    expect(plainReplacement(Buffer.from('abc')).toString()).toBe('***');
    expect(plainReplacement(Buffer.from('x'.repeat(25))).toString()).toBe(CREDENTIAL_REMOVED_MARKER + '     ');
    expect(plainReplacement(Buffer.from('a'.repeat(30) + '\n' + 'b'.repeat(5))).toString().split('\n').length).toBe(2);
  });
});

describe('SEC-164 1d: crash safety', () => {
  it('an interrupted write is finished after a restart, and a done one is just cleared', () => {
    const f = path.join(stateDir, 'logs', 'a.log');
    fs.writeFileSync(f, `k ${gh}\n`);
    const st = fs.statSync(f);
    const rep = plainReplacement(Buffer.from(gh));
    const intent: WriteIntent = { path: f, dev: st.dev, ino: st.ino, offset: 2, replacement: rep.toString('base64'), originalSha: crypto.createHash('sha256').update(gh).digest('hex') };
    expect(reapplyIntent(intent)).toBe(true);
    expect(fs.readFileSync(f, 'utf8')).toBe(`k ${rep.toString()}\n`);
    expect(reapplyIntent(intent)).toBe(true); // already the replacement
  });

  it('bytes that are neither the original nor the replacement are left alone (no torn-write guessing)', () => {
    const f = path.join(stateDir, 'logs', 'a.log');
    const rep = plainReplacement(Buffer.from(gh));
    const other = 'path/to/some/other/file/name/that/is/long';
    fs.writeFileSync(f, `k ${other.slice(0, gh.length)}\n`);
    const st = fs.statSync(f);
    const intent: WriteIntent = { path: f, dev: st.dev, ino: st.ino, offset: 2, replacement: rep.toString('base64'), originalSha: crypto.createHash('sha256').update(gh).digest('hex') };
    expect(reapplyIntent(intent)).toBe(true);
    expect(fs.readFileSync(f, 'utf8')).toContain(other.slice(0, gh.length));
  });

  it('an intent on a never-touch or hard-linked file is cleared without writing', () => {
    const f = path.join(stateDir, 'config.json');
    fs.writeFileSync(f, `{"k":"${gh}"}`);
    const st = fs.statSync(f);
    const rep = plainReplacement(Buffer.from(gh));
    const intent: WriteIntent = { path: f, dev: st.dev, ino: st.ino, offset: 6, replacement: rep.toString('base64'), originalSha: crypto.createHash('sha256').update(gh).digest('hex') };
    expect(reapplyIntent(intent, neverTouchIdentities(projectDir, stateDir))).toBe(true);
    expect(fs.readFileSync(f, 'utf8')).toContain(gh);
  });
});

describe('SEC-164 1d: review fixes', () => {
  it('a plain file with an invalid UTF-8 byte before the key masks exactly the key', () => {
    const f = path.join(stateDir, 'logs', 'bin.log');
    const content = Buffer.concat([Buffer.from('pre '), Buffer.from([0xff, 0xfe, 0x80]), Buffer.from(` ${gh} post\n`)]);
    fs.writeFileSync(f, content);
    sweepFile(t(f, false), null, 'r', 'on', deps());
    const out = fs.readFileSync(f);
    expect(out.length).toBe(content.length);
    expect(out.subarray(0, 7).equals(content.subarray(0, 7))).toBe(true); // the binary bytes are untouched
    expect(out.toString('latin1')).not.toContain(gh);
    expect(out.toString('latin1').endsWith(' post\n')).toBe(true);
  });

  it('a plain line longer than one slice does not stall the file: a key after it is still masked', () => {
    const f = path.join(stateDir, 'logs', 'long.log');
    const long = 'a'.repeat(3 * 1024 * 1024);
    fs.writeFileSync(f, `${long} ${gh}\nnext ${gh}\n`);
    const r = sweepFile(t(f, false), null, 'r', 'on', deps());
    const out = fs.readFileSync(f, 'latin1');
    expect(out).not.toContain(gh);
    expect(out.length).toBe(long.length + gh.length * 2 + 8);
    expect(r.state!.checkedThrough).toBe(out.length);
  });

  it('an idle tail is masked but its mark stays at the line start, so a continued line is checked whole', () => {
    const f = path.join(stateDir, 'logs', 'tail.log');
    fs.writeFileSync(f, `done\ntail ${gh}`);
    const r = sweepFile(t(f), null, 'r', 'on', deps({ now: () => Date.now() + 61_000 }));
    expect(fs.readFileSync(f, 'utf8')).not.toContain(gh);
    expect(r.state!.checkedThrough).toBe('done\n'.length);
  });

  it('a file truncated and regrown on the same inode is checked again from the start', () => {
    const f = path.join(stateDir, 'logs', 'regrow.log');
    fs.writeFileSync(f, 'first content line\n');
    const r1 = sweepFile(t(f), null, 'r', 'on', deps());
    const fd = fs.openSync(f, 'r+');
    fs.ftruncateSync(fd, 0);
    fs.writeSync(fd, Buffer.from(`NEW ${gh} and much more text so it is longer\n`), 0, undefined, 0);
    fs.closeSync(fd);
    sweepFile(t(f), r1.state, 'r', 'on', deps());
    expect(fs.readFileSync(f, 'utf8')).not.toContain(gh);
  });

  it('a listed folder reached through a directory link is never entered', async () => {
    const outside = path.join(root, 'outside-logs');
    fs.mkdirSync(outside);
    fs.writeFileSync(path.join(outside, 'x.jsonl'), 'x');
    fs.mkdirSync(path.join(projectDir, 'logs-real'), { recursive: true });
    fs.symlinkSync(outside, path.join(stateDir, 'hook-events'));
    const list = (await listSweepTargets({ projectDir, stateDir, configHomes: [] })).map((x) => x.path);
    expect(list.some((p) => p.startsWith(outside) || p.includes('hook-events'))).toBe(false);
  });

  it('a Claude project folder with no recorded cwd, or one cwd outside the project, is not confirmed', async () => {
    const home = path.join(root, 'home2', '.claude');
    const mine = path.join(home, 'projects', encodedProjectName(projectDir));
    fs.mkdirSync(mine, { recursive: true });
    fs.writeFileSync(path.join(mine, 'a.jsonl'), JSON.stringify({ type: 'x' }) + '\n');
    expect((await listSweepTargets({ projectDir, stateDir, configHomes: [home] })).length).toBe(0);
    fs.writeFileSync(path.join(mine, 'b.jsonl'), JSON.stringify({ cwd: projectDir }) + '\n');
    fs.writeFileSync(path.join(mine, 'c.jsonl'), JSON.stringify({ cwd: '/somewhere/else' }) + '\n');
    expect((await listSweepTargets({ projectDir, stateDir, configHomes: [home] })).length).toBe(0);
  });
});

describe('SEC-164 1d: the fixed list', () => {
  it('takes only this agent\'s Claude project folders confirmed by cwd, never the memory link, plus the listed logs', async () => {
    const home = path.join(root, 'home', '.claude');
    const mine = path.join(home, 'projects', encodedProjectName(projectDir));
    const other = path.join(home, 'projects', encodedProjectName(path.join(root, 'someone-else')));
    fs.mkdirSync(path.join(mine, 'sess1', 'tool-results'), { recursive: true });
    fs.mkdirSync(path.join(mine, 'memory'), { recursive: true });
    fs.mkdirSync(other, { recursive: true });
    fs.writeFileSync(path.join(mine, 's.jsonl'), JSON.stringify({ cwd: projectDir }) + '\n');
    fs.writeFileSync(path.join(mine, 'sess1', 'tool-results', 'out.txt'), 'x');
    fs.writeFileSync(path.join(mine, 'memory', 'MEMORY.md'), 'x');
    fs.writeFileSync(path.join(other, 's.jsonl'), JSON.stringify({ cwd: path.join(root, 'someone-else') }) + '\n');
    fs.writeFileSync(path.join(stateDir, 'logs', 'server.log'), 'x');
    fs.writeFileSync(path.join(stateDir, 'logs', 'credential-scrub.jsonl'), 'x');
    fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
    const list = (await listSweepTargets({ projectDir, stateDir, configHomes: [home] })).map((x) => path.relative(root, x.path));
    expect(list).toContain(path.relative(root, path.join(mine, 's.jsonl')));
    expect(list).toContain(path.relative(root, path.join(mine, 'sess1', 'tool-results', 'out.txt')));
    expect(list).toContain(path.relative(root, path.join(stateDir, 'logs', 'server.log')));
    expect(list.some((p) => p.includes('memory'))).toBe(false);
    expect(list.some((p) => p.includes('someone-else'))).toBe(false);
    expect(list.some((p) => p.endsWith('credential-scrub.jsonl'))).toBe(false);
    expect(list.some((p) => p.endsWith('config.json'))).toBe(false);
  });

  it('paces the first pass by the load verdict', () => {
    expect(firstPassBytesPerMinute('ok')).toBe(Number.POSITIVE_INFINITY);
    expect(firstPassBytesPerMinute('elevated')).toBe(200 * 1024 * 1024);
    expect(firstPassBytesPerMinute('unknown')).toBe(200 * 1024 * 1024);
    expect(firstPassBytesPerMinute('saturated')).toBe(20 * 1024 * 1024);
    expect(firstPassBytesPerMinute('impaired')).toBe(20 * 1024 * 1024);
  });
});

describe('SEC-164 1d: the runner', () => {
  function runner(over: Partial<ConstructorParameters<typeof CredentialSweepRunner>[0]> = {}, clock = { t: 1_000_000 }) {
    const reports: string[] = [];
    const r = new CredentialSweepRunner({
      projectDir, stateDir, mode: () => 'on', intervalSeconds: () => 15, loadVerdict: () => 'ok',
      configHomes: () => [], codexHome: () => null, ownCredentials: () => null, shortCredentialCount: () => 0,
      patternsSource: 'p1', report: (x) => reports.push(x), now: () => clock.t, ...over,
    });
    return { r, reports, clock };
  }

  it('masks a listed log, writes the record without the value, and reports counts by kind', async () => {
    const f = path.join(stateDir, 'logs', 'server.log');
    fs.writeFileSync(f, `boot\nleaked ${gh}\n`);
    const { r } = runner();
    await r.tick();
    expect(fs.readFileSync(f, 'utf8')).not.toContain(gh);
    const rec = fs.readFileSync(path.join(stateDir, 'logs', 'credential-scrub.jsonl'), 'utf8');
    expect(rec).not.toContain(gh);
    expect(rec).not.toContain('server.log');
    const s = r.status();
    expect(Object.values(s.roots.logs!.masked).reduce((a, b) => a + b, 0)).toBe(1);
    expect(s.pendingIntents).toBe(0);
    expect(JSON.stringify(s)).not.toContain(gh);
    r.stop();
  });

  it('a dry run over an idle-tail key records it once, not on every pass, and nothing stays pending', async () => {
    const f = path.join(stateDir, 'logs', 'tail.log');
    fs.writeFileSync(f, `done\ntail ${gh}`);
    const old = new Date(Date.now() - 120_000);
    fs.utimesSync(f, old, old);
    const { r } = runner({ mode: () => 'dry-run', now: () => Date.now() });
    await r.tick(); await r.tick(); await r.tick();
    const rows = fs.readFileSync(path.join(stateDir, 'logs', 'credential-scrub.jsonl'), 'utf8').trim().split('\n');
    expect(rows).toHaveLength(1);
    expect(fs.readFileSync(f, 'utf8')).toContain(gh); // dry run writes nothing
    expect(r.status().roots.logs!.bytesPending).toBe(0);
    r.stop();
  });

  it('looks at a file it already checked without a blocking file call, and still finds a later key', async () => {
    const f = path.join(stateDir, 'logs', 'server.log');
    fs.writeFileSync(f, 'boot\n');
    const { r } = runner();
    await r.tick();
    const blocking = vi.spyOn(fs, 'lstatSync');
    try {
      await r.tick();
      expect(blocking.mock.calls.filter(([p]) => p === f)).toEqual([]);
    } finally { blocking.mockRestore(); }
    fs.appendFileSync(f, `leaked ${gh}\n`);
    await r.tick();
    expect(fs.readFileSync(f, 'utf8')).not.toContain(gh);
    r.stop();
  });

  it('a file that leaves between the listing and the look is reported, and the others are still checked', async () => {
    const gone = path.join(stateDir, 'logs', 'a-gone.log');
    const f = path.join(stateDir, 'logs', 'server.log');
    fs.writeFileSync(gone, 'boot\n');
    fs.writeFileSync(f, `leaked ${gh}\n`);
    const real = fs.promises.lstat.bind(fs.promises);
    const look = vi.spyOn(fs.promises, 'lstat').mockImplementation(((p: string) => {
      if (p === gone) fs.renameSync(gone, path.join(root, 'moved.log'));
      return real(p);
    }) as never);
    const { r } = runner();
    try { await r.tick(); } finally { look.mockRestore(); }
    expect(fs.readFileSync(f, 'utf8')).not.toContain(gh);
    expect(r.status().unmeasured.map((u) => u.reason)).toEqual(['unreadable']);
    r.stop();
  });

  // One pass under a saturated machine reads 20 MB, 4 MB of each file. The log folder is listed before the Local Verify folder.
  const MB = 1024 * 1024;
  const plain = Buffer.from('an ordinary line of a record\n'.repeat(Math.ceil((5 * MB) / 29)));
  function big(name: string, minutesAgo: number, dir = path.join(stateDir, 'logs')): string {
    fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, name);
    fs.writeFileSync(f, plain);
    const at = new Date(Date.now() - minutesAgo * 60_000);
    fs.utimesSync(f, at, at);
    return f;
  }
  function small(name: string, minutesAgo: number): string {
    const dir = path.join(stateDir, 'state', 'local-verify');
    fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, name);
    fs.writeFileSync(f, `leaked ${gh}\n`);
    const at = new Date(Date.now() - minutesAgo * 60_000);
    fs.utimesSync(f, at, at);
    return f;
  }

  it('checks what was written last before an old backlog', async () => {
    for (let i = 0; i < 8; i++) big(`backlog-${i}.log`, 600 + i);
    const fresh = small('fresh.log', 0);
    const { r } = runner({ loadVerdict: () => 'saturated' });
    await r.tick();
    expect(fs.readFileSync(fresh, 'utf8')).not.toContain(gh);
    r.stop();
  });

  it('still reaches the file that has waited longest when fresh files alone would fill the pass', async () => {
    for (let i = 0; i < 8; i++) big(`fresh-${i}.log`, i);
    const old = small('old.log', 600);
    const { r } = runner({ loadVerdict: () => 'saturated' });
    await r.tick();
    expect(fs.readFileSync(old, 'utf8')).not.toContain(gh);
    r.stop();
  });

  it('stops when its bytes are used: the rest is not opened, counts as not checked, and is done by the next passes', async () => {
    const files = Array.from({ length: 12 }, (_, i) => big(`backlog-${i}.log`, 600 + i));
    const { r, clock } = runner({ loadVerdict: () => 'saturated' });
    const open = vi.spyOn(fs, 'openSync');
    let opened: Set<unknown>;
    try { await r.tick(); opened = new Set(open.mock.calls.map(([p]) => p).filter((p) => files.includes(p as string))); } finally { open.mockRestore(); }
    expect(opened.size).toBeLessThan(files.length);
    const s = r.status().firstPass;
    expect(s.done).toBe(false);
    expect(s.bytesChecked + r.status().roots.logs!.bytesPending).toBe(s.bytesTotal);
    for (let i = 0; i < 8 && !r.status().firstPass.done; i++) { clock.t += 60_000; await r.tick(); }
    expect(r.status().firstPass).toMatchObject({ done: true, bytesChecked: s.bytesTotal });
    r.stop();
  });

  // One minute's worth is 20 MB, and a pass finishes the piece of 4 MB it has begun.
  const MINUTE = 24 * MB;
  it('a pass that comes late makes up for the minutes since the one before, one directly behind it does not', async () => {
    for (let i = 0; i < 12; i++) big(`backlog-${i}.log`, 600 + i);
    const { r, clock } = runner({ loadVerdict: () => 'saturated' });
    const read = async (later: number) => { const before = r.status().firstPass.bytesChecked; clock.t += later; await r.tick(); return r.status().firstPass.bytesChecked - before; };
    const first = await read(0);
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThanOrEqual(MINUTE);
    expect(await read(15_000)).toBe(0);
    expect(await read(8 * 60_000)).toBeGreaterThan(MINUTE);
    r.stop();
  });

  it('a clock that was set back gives one minute of reading, not a standstill', async () => {
    for (let i = 0; i < 10; i++) big(`backlog-${i}.log`, 600 + i);
    const { r, clock } = runner({ loadVerdict: () => 'saturated' }, { t: 10_000_000 });
    await r.tick();
    const before = r.status().firstPass.bytesChecked;
    clock.t -= 3_600_000;
    await r.tick();
    const more = r.status().firstPass.bytesChecked - before;
    expect(more).toBeGreaterThan(0);
    expect(more).toBeLessThanOrEqual(MINUTE);
    r.stop();
  });

  it('opens a file with a line too long to check only once, and goes on counting it as not checked', async () => {
    const f = path.join(stateDir, 'logs', 'long.jsonl');
    fs.writeFileSync(f, '{}\n' + 'x'.repeat(33 * MB));
    const { r, clock } = runner();
    await r.tick();
    const first = r.status();
    clock.t += 60_000;
    const open = vi.spyOn(fs, 'openSync');
    try { await r.tick(); expect(open.mock.calls.filter(([p]) => p === f)).toEqual([]); } finally { open.mockRestore(); }
    expect(r.status().firstPass).toMatchObject({ done: false, bytesChecked: first.firstPass.bytesChecked });
    expect(r.status().roots.logs!.bytesPending).toBeGreaterThanOrEqual(33 * MB);
    expect(r.status().unmeasured.map((u) => u.reason)).toEqual(['unscannable']);
    r.stop();
  });

  it('a folder that waits after a failed read keeps how far its files were checked', async () => {
    const f = path.join(stateDir, 'logs', 'server.log');
    const gone = path.join(stateDir, 'logs', 'a-gone.log');
    fs.writeFileSync(f, `leaked ${gh}\n`);
    fs.writeFileSync(gone, 'boot\n');
    const real = fs.promises.lstat.bind(fs.promises);
    const look = vi.spyOn(fs.promises, 'lstat').mockImplementation(((p: string) => {
      if (p === gone) fs.renameSync(gone, path.join(root, 'moved.log')); // it leaves after the listing: the folder waits 15 seconds
      return real(p);
    }) as never);
    const { r, clock } = runner({ mode: () => 'dry-run' });
    try { await r.tick(); } finally { look.mockRestore(); }
    clock.t += 5_000; await r.tick();
    clock.t += 60_000; await r.tick();
    const rows = fs.readFileSync(path.join(stateDir, 'logs', 'credential-scrub.jsonl'), 'utf8').trim().split('\n');
    expect(rows).toHaveLength(1);
    r.stop();
  });

  it('with the switch off it touches nothing', async () => {
    const f = path.join(stateDir, 'logs', 'server.log');
    fs.writeFileSync(f, `leaked ${gh}\n`);
    const { r } = runner({ mode: () => 'off' });
    await r.tick();
    expect(fs.readFileSync(f, 'utf8')).toContain(gh);
    r.stop();
  });

  it('the breaker stops the sweeper after five throwing passes, reports once, and retries after 30 minutes', async () => {
    const clock = { t: 1_000_000 };
    let calls = 0;
    const { r, reports } = runner({ configHomes: () => { calls++; throw new Error('boom'); } }, clock);
    for (let i = 0; i < 5; i++) { await r.tick(); clock.t += 15_000; }
    expect(reports).toHaveLength(1);
    const before = calls;
    await r.tick();
    expect(calls).toBe(before); // breaker open: no pass
    clock.t += 30 * 60_000;
    await r.tick();
    expect(calls).toBe(before + 1);
    expect(r.status().breakerOpenUntil).toBeNull();
    r.stop();
  });
});

describe('the cleaner of old logs leaves database files alone', () => {
  const file = (name: string) => path.join(stateDir, 'logs', name);
  /** A real, closed database whose rows hold a made-up key. */
  function database(name: string): string {
    const db = new Database(file(name));
    db.exec('CREATE TABLE words (word TEXT)');
    const add = db.prepare('INSERT INTO words VALUES (?)');
    for (const w of ['lantern', gh, 'harbour']) add.run(w);
    db.close();
    return file(name);
  }
  function unfinished(f: string): WriteIntent {
    const st = fs.statSync(f);
    return {
      path: f, dev: st.dev, ino: st.ino, offset: fs.readFileSync(f).indexOf(gh),
      replacement: plainReplacement(Buffer.from(gh)).toString('base64'),
      originalSha: crypto.createHash('sha256').update(gh).digest('hex'),
    };
  }

  for (const name of ['words.db', 'words.sqlite', 'words.sqlite3', 'words.db-wal', 'words.db-shm', 'words.db-journal']) {
    it(`a file named ${name} is skipped with a reason and stays as it was`, () => {
      const f = file(name);
      fs.writeFileSync(f, `lantern ${gh}\n`);
      const before = fs.readFileSync(f);
      const r = sweepFile(t(f), null, 'r', 'on', deps());
      expect(r.result.skipped).toBe('not-text');
      expect(r.result.masked).toBe(0);
      expect(fs.readFileSync(f).equals(before)).toBe(true);
    });
  }

  it('a database under a text name is skipped and still opens, and the text file beside it is cleaned', async () => {
    const f = database('words.log');
    const before = fs.readFileSync(f);
    const text = file('plain.log');
    fs.writeFileSync(text, `lantern ${gh}\n`);
    const r = new CredentialSweepRunner({
      projectDir, stateDir, mode: () => 'on', intervalSeconds: () => 15, loadVerdict: () => 'ok',
      configHomes: () => [], codexHome: () => null, ownCredentials: () => null, shortCredentialCount: () => 0,
      patternsSource: 'p1', report: () => {}, now: () => 1_000_000,
    });
    try {
      await r.tick();
      expect(fs.readFileSync(f).equals(before)).toBe(true);
      expect(fs.readFileSync(text, 'utf8')).toBe(`lantern ${plainReplacement(Buffer.from(gh)).toString()}\n`);
      const s = r.status();
      expect(s.unmeasured.map((u) => u.reason)).toEqual(['not-text']);
      expect(s.firstPass.done).toBe(true); // a skipped file is not waiting for anything
      expect(s.firstPass.bytesSkipped).toBe(before.length);
      expect(s.firstPass.bytesChecked).toBe(fs.statSync(text).size);
    } finally { r.stop(); }
    const db = new Database(f, { readonly: true });
    try {
      expect(db.pragma('integrity_check', { simple: true })).toBe('ok');
      expect(db.prepare('SELECT count(*) AS n FROM words').get()).toEqual({ n: 3 });
    } finally { db.close(); }
  });

  it('a write left unfinished in a database is not completed after a restart, whatever its name', () => {
    for (const name of ['words.db', 'words.log']) {
      const f = database(name);
      const before = fs.readFileSync(f);
      expect(reapplyIntent(unfinished(f))).toBe(true); // nothing is left to do for it
      expect(fs.readFileSync(f).equals(before)).toBe(true);
      expect(sweepFile(t(f), null, 'r', 'on', deps()).result.skipped).toBe('not-text');
    }
  });

  const binary = [0xff, 0xfe, 0x81, 0xc3, 0x28];

  it('a binary file that is no database is skipped, at its start and behind a long piece of text', () => {
    for (const lead of ['', 'lantern harbour\n'.repeat(1000)]) {
      const f = file('picture.bin');
      fs.writeFileSync(f, Buffer.concat([Buffer.from(lead), Buffer.from(binary), Buffer.from(` ${gh}\n`)]));
      const before = fs.readFileSync(f);
      const r = sweepFile(t(f), null, 'r', 'on', deps());
      expect(r.result.skipped).toBe('not-text');
      expect(fs.readFileSync(f).equals(before)).toBe(true);
    }
  });

  it('a write left unfinished in a binary file is not completed', () => {
    for (const [name, bytes] of [['picture.bin', binary], ['words.log', [0]]] as const) {
      const f = file(name);
      fs.writeFileSync(f, Buffer.concat([Buffer.from('lantern harbour\n'.repeat(1100)), Buffer.from(bytes), Buffer.from(` ${gh}\n`)]));
      const before = fs.readFileSync(f);
      expect(reapplyIntent(unfinished(f))).toBe(true);
      expect(fs.readFileSync(f).equals(before)).toBe(true);
    }
  });

  it('a file with a log name is skipped when a zero byte stands far behind its start', () => {
    const f = file('words.log');
    fs.writeFileSync(f, `${'lantern harbour\n'.repeat(1100)}\0 ${gh}\n`);
    const before = fs.readFileSync(f);
    expect(sweepFile(t(f), null, 'r', 'on', deps()).result.skipped).toBe('not-text');
    expect(fs.readFileSync(f).equals(before)).toBe(true);
  });

  it('a JSON line longer than one piece is skipped with a zero byte in its later part', () => {
    const f = file('words.jsonl');
    fs.writeFileSync(f, `{"out":"${'a'.repeat(1_500_000)}\0 ${gh}"}\n`);
    const before = fs.readFileSync(f);
    expect(sweepFile(t(f), null, 'r', 'on', deps()).result.skipped).toBe('not-text');
    expect(fs.readFileSync(f).equals(before)).toBe(true);
  });

  it('a JSON line longer than one piece is still cleaned when it is text', () => {
    const f = file('words.jsonl');
    const long = 'a'.repeat(1_500_000);
    fs.writeFileSync(f, `{"out":"${long} ${gh}"}\n`);
    const size = fs.statSync(f).size;
    const r = sweepFile(t(f), null, 'r', 'on', deps());
    expect(r.result.skipped).toBeUndefined();
    expect(r.result.masked).toBe(1);
    const after = fs.readFileSync(f, 'utf8');
    expect(after).not.toContain(gh);
    expect(after.length).toBe(size);
    expect((JSON.parse(after) as { out: string }).out.startsWith(long)).toBe(true);
  });

  it('a text file without a log name is cleaned, also when a character is cut in two between two pieces', () => {
    const f = file('answer.txt');
    const long = '€'.repeat(400_000); // three bytes each: the cuts fall inside a character
    fs.writeFileSync(f, `${long} ${gh}\n`);
    const r = sweepFile(t(f), null, 'r', 'on', deps());
    expect(r.result.skipped).toBeUndefined();
    expect(fs.readFileSync(f, 'utf8')).toBe(`${long} ${plainReplacement(Buffer.from(gh)).toString()}\n`);
  });

  it('a write left unfinished in a text file is still completed', () => {
    for (const name of ['plain.log', 'answer.txt']) {
      const f = file(name);
      fs.writeFileSync(f, `${'€'.repeat(4000)} ${gh}\n`);
      expect(reapplyIntent(unfinished(f))).toBe(true);
      expect(fs.readFileSync(f, 'utf8')).toBe(`${'€'.repeat(4000)} ${plainReplacement(Buffer.from(gh)).toString()}\n`);
    }
  });
});

describe('SEC-164 1d: wiring', () => {
  const read = (p: string) => fs.readFileSync(path.resolve(p), 'utf-8');
  it('the server builds and starts the sweeper, passes it to the routes, and stops it on shutdown', () => {
    const src = read('src/server/AgentServer.ts');
    expect(src).toContain('this.credentialSweeper = new CredentialSweepRunner({');
    expect(src).toContain('this.credentialSweeper.start();');
    expect(src).toContain('credentialSweeper: this.credentialSweeper,');
    expect(src).toContain('this.credentialSweeper?.stop();');
    expect(read('src/server/routes.ts')).toContain("router.get('/credential-scrub', (_req, res) => {");
  });
  it('the settings API cannot change security.credentialScrub (security is not a patchable block)', () => {
    expect(PATCHABLE_CONFIG_KEYS.has('security')).toBe(false);
  });
});

describe('SEC-164 sweep shares the event loop', () => {
  it('yields a turn once its time slice is spent, and not before', async () => {
    let ran = false; setImmediate(() => { ran = true; });
    await makeYielder(1e9)();
    expect(ran).toBe(false);
    await makeYielder(0)();
    expect(ran).toBe(true);
  });
});
