// safe-fs-allow: test file — tmp dirs via mkdtemp/rm only.
/**
 * The Telegram and Slack relay scripts take `--action-ref <id>` and
 * `--request-kind delegated-ask` before the topic / channel, and pass them to their routes as
 * observe-only `metadata.actionRef` / `metadata.requestKind`
 * (docs/specs/access-evidence-observe.md §4). `--help-flags` lists them, so a session can check
 * a customised old copy before passing them. Runs the REAL templates under bash with a fake curl.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { slackSessionMetadata, slackSessionMetadataAllowed } from '../../src/server/slackSessionMetadata.js';

const run = promisify(execFile);
const OP = 'tests/unit/relay-scripts-access-flags.test.ts';
const script = (name: string) => path.resolve(__dirname, `../../src/templates/scripts/${name}`);
const REF = '0123456789abcdef01234567';

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-access-flags-'));
  fs.mkdirSync(path.join(dir, '.instar'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.instar', 'config.json'), JSON.stringify({ projectName: 'echo', port: 4099, authToken: 'tok' }));
});
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: OP }); });

/** A fake curl: records every `-d` body, answers 200 with a small JSON body. */
function fakeCurl(): string {
  const bin = path.join(dir, 'bin');
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, 'curl'), `#!/bin/bash
prev=""; url=""
for a in "$@"; do
  [ "$prev" = "-d" ] && printf '%s\\n' "$a" >> "${dir}/bodies"
  case "$a" in http*) url="$a" ;; esac
  prev="$a"
done
printf '%s\\n' "$url" >> "${dir}/urls"
case "$url" in
  */messaging/preflight) printf '{"advisories":[]}' ;;
  */telegram/reply/*) printf '{"ok":true,"messageId":7}\\n200' ;;
  */telegram/*) printf '' ;;
  *) printf '{"ok":true,"messageId":7}\\n200' ;;
esac
`, { mode: 0o755 });
  return bin;
}

function exec(scriptPath: string, args: string[], env: Record<string, string> = {}) {
  const bin = fakeCurl();
  return run('bash', [scriptPath, ...args], {
    cwd: dir,
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, INSTAR_PORT: '4099', INSTAR_AUTH_TOKEN: 'tok', INSTAR_AGENT_ID: 'a', ...env },
  }).then((r) => ({ ...r, code: 0 }), (e) => e as { stdout: string; stderr: string; code: number });
}

function bodies(): Array<Record<string, unknown>> {
  if (!fs.existsSync(path.join(dir, 'bodies'))) return [];
  return fs.readFileSync(path.join(dir, 'bodies'), 'utf8').split('\n').filter(Boolean).flatMap((l) => {
    try { return [JSON.parse(l) as Record<string, unknown>]; } catch { return []; }
  });
}
// The LAST body with text is the send: telegram-reply.sh first posts an outbound-advisory preflight
// (its text comes from a here-string, so it carries a trailing newline), then the real send.
const sendBody = () => {
  // Fail loudly if the script never made the real send: otherwise the preflight body would stand in
  // for it and the negative tests (clamp/drop, no metadata) would pass without proving anything.
  const urls = fs.existsSync(path.join(dir, 'urls')) ? fs.readFileSync(path.join(dir, 'urls'), 'utf8').split('\n').filter(Boolean) : [];
  if (!urls.some((u) => !u.endsWith('/messaging/preflight'))) throw new Error('the relay script made no real send');
  return bodies().filter((b) => typeof b.text === 'string').at(-1) ?? {};
};

describe('telegram-reply.sh', () => {
  it('--help-flags lists the access-evidence flags and sends nothing', async () => {
    const r = await exec(script('telegram-reply.sh'), ['--help-flags']);
    expect(r.code).toBe(0);
    expect(r.stdout).toMatch(/^flags:.*--action-ref.*--request-kind.*--help-flags/m);
    expect(bodies()).toEqual([]);
  });

  it('carries actionRef and requestKind as metadata, never as message text', async () => {
    await exec(script('telegram-reply.sh'), ['--action-ref', REF, '--request-kind', 'delegated-ask', '12476', 'Could support rename the app?']);
    const body = sendBody();
    expect(body.text).toBe('Could support rename the app?');
    expect(body.metadata).toMatchObject({ actionRef: REF, requestKind: 'delegated-ask' });
  });

  it('clamps a hostile action ref to the id charset and drops an unknown request kind', async () => {
    await exec(script('telegram-reply.sh'), ['--action-ref', 'ABC"; echo x', '--request-kind', 'other', '12476', 'hello']);
    const body = sendBody();
    expect(JSON.stringify(body.metadata ?? {})).not.toContain('echo');
    expect((body.metadata as Record<string, unknown> | undefined)?.requestKind).toBeUndefined();
  });

  it('adds no access metadata when neither flag is given', async () => {
    await exec(script('telegram-reply.sh'), ['12476', 'hello']);
    const meta = sendBody().metadata as Record<string, unknown> | undefined;
    expect(meta?.actionRef).toBeUndefined();
    expect(meta?.requestKind).toBeUndefined();
  });

  it('an old customised copy without the flags does not list them (the check the awareness entry asks for)', async () => {
    const current = fs.readFileSync(script('telegram-reply.sh'), 'utf8');
    // Strip the three new case arms: what a customised pre-feature copy looks like.
    const old = current
      .replace(/\n {4}--action-ref\)\n[\s\S]*?;;\n/, '\n')
      .replace(/\n {4}--request-kind\)\n[\s\S]*?;;\n/, '\n')
      .replace(/\n {4}--help-flags\)\n[\s\S]*?;;\n/, '\n');
    expect(old).not.toContain('--help-flags)');
    const oldPath = path.join(dir, 'old-telegram-reply.sh');
    fs.writeFileSync(oldPath, old, { mode: 0o755 });
    const r = await exec(oldPath, ['--help-flags']);
    expect(`${r.stdout ?? ''}`).not.toMatch(/^flags:.*--action-ref/m);
  });
});

describe('slack-reply.sh', () => {
  it('--help-flags lists the access-evidence flags', async () => {
    const r = await exec(script('slack-reply.sh'), ['--help-flags']);
    expect(r.code).toBe(0);
    expect(r.stdout).toMatch(/^flags:.*--action-ref.*--request-kind.*--help-flags/m);
  });

  it('carries actionRef and requestKind as metadata', async () => {
    await exec(script('slack-reply.sh'), ['--action-ref', REF, '--request-kind', 'delegated-ask', 'C0123ABCD', 'Could support rename the app?']);
    const body = sendBody();
    expect(String(body.text)).toContain('Could support rename the app?');
    expect(body.metadata).toMatchObject({ actionRef: REF, requestKind: 'delegated-ask' });
  });

  it('the Slack session route admits the two fields and passes them through', () => {
    const metadata = { actionRef: REF, requestKind: 'delegated-ask', toneAdvisoryAck: 'R' };
    expect(slackSessionMetadataAllowed(metadata)).toBe(true);
    expect(slackSessionMetadata({ metadata })).toEqual(metadata);
    expect(slackSessionMetadataAllowed({ actionRef: REF, allowDuplicate: true })).toBe(false);
  });
});
