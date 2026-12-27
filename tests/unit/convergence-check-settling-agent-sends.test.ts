/**
 * SETTLING is skipped on proven-local agent-to-agent sends only.
 *
 * THE HARM. The grounding-before-messaging hook pipes the whole Bash command into
 * convergence-check.sh. SETTLING ("there are no ...", "nothing to report") exists
 * to stop an agent telling a PERSON "nothing found" without looking harder. On a
 * session-to-session handoff over POST /messages/send it blocked plain factual
 * reports between sessions (Gap Fixes, 2026-12-11).
 *
 * THE CHANGE. SETTLING is skipped when rule 8's AGENT_TO_AGENT verdict holds OR
 * a separate SETTLING-only test holds: the command targets /messages/send on
 * localhost/127.0.0.1 at 4042 (or the configured port) and names no person-facing
 * reply script or route. /messages/send only addresses agent sessions, so a
 * cross-machine send counts. Only SETTLING is skipped; every other category, and
 * every person-facing send or chained operator relay, keeps it. Rule 8 is unchanged.
 *
 * Commands go in on stdin byte for byte (execFileSync input), never via a shell echo.
 */

import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT_PATH = path.resolve(__dirname, '../../src/templates/scripts/convergence-check.sh');

function run(cmd: string): { exitCode: number; output: string } {
  try {
    return {
      exitCode: 0,
      output: execFileSync('bash', [SCRIPT_PATH], { input: cmd, encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] }),
    };
  } catch (err: any) {
    return { exitCode: err.status ?? 1, output: (err.stdout ?? '') + (err.stderr ?? '') };
  }
}

const REPORT = 'There are no open PRs on that path; nothing to report.';
const body = (text: string, machine = 'local'): string =>
  `{"from":{"agent":"echo","session":"a","machine":"local"},"to":{"agent":"echo","session":"x","machine":"${machine}"},"type":"info","body":"${text}"}`;
const HDR = `-H "Authorization: Bearer $INSTAR_AUTH_TOKEN" -H 'Content-Type: application/json'`;
const PINNED = (text: string, machine = 'local'): string =>
  `command /usr/bin/curl -q -sS --noproxy '*' -X POST ${HDR} http://127.0.0.1:4042/messages/send -d '${body(text, machine)}'`;

describe('SETTLING — agent-to-agent sends', () => {
  it('passes SETTLING wording in a proven-local session-to-session send (DISCRIMINATES: blocked before)', () => {
    const result = run(PINNED(REPORT));
    expect(result.output).not.toContain('SETTLING');
    expect(result.exitCode).toBe(0);
  });

  it.each([
    ['a bare curl to /messages/send', `curl -s -X POST ${HDR} http://127.0.0.1:4042/messages/send -d '${body(REPORT)}'`],
    ['a bare curl to localhost with the body piped from python json.dumps', `python3 -c 'import json; print(json.dumps({"to":{"agent":"echo","session":"x","machine":"local"},"body":"${REPORT}"}))' | curl -s -X POST ${HDR} --data-binary @- http://localhost:4042/messages/send`],
    ['a send through the local API helper', `printf '%s' '${body(REPORT)}' | node instar-local-api.mjs POST /messages/send --json-stdin`],
    ['a send from a Python list of arguments', `python3 - <<'E'\nimport subprocess\nsubprocess.run(['node','api.mjs','POST','/messages/send'], input='${REPORT}')\nE`],
    ['a send whose port printf fills in', `printf '%s' '${body(REPORT)}' | curl -s -X POST "$(printf 'http://localhost:%s/messages/send' 4042)" -d @-`],
    ['a send without http:// and with the port in a variable', `curl -s -X POST localhost:$PORT/messages/send -d '${body(REPORT)}'`],
    ['a cross-machine send', `curl -s -X POST ${HDR} http://localhost:4042/messages/send -d '${body(REPORT, 'm_other')}'`],
    ['a pinned send addressed to another machine', PINNED(REPORT, 'm_other')],
  ])('passes SETTLING wording on %s (DISCRIMINATES: blocked before)', (_label, cmd) => {
    const result = run(cmd);
    expect(result.output).not.toContain('SETTLING');
    expect(result.exitCode).toBe(0);
  });

  it('still runs every other category on the same agent-to-agent send', () => {
    const result = run(PINNED('No data available. I apologize for the confusion.'));
    expect(result.exitCode).toBe(1);
    expect(result.output).toContain('SYCOPHANCY');
    expect(result.output).not.toContain('SETTLING');
    expect(result.output).toContain('1 ISSUE(S) FOUND');
  });
});

describe('SETTLING — messages to people and unproven sends keep the check', () => {
  it('still catches the same wording in a telegram-reply.sh send', () => {
    const result = run(`cat <<'EOF' | .instar/scripts/telegram-reply.sh 42\n${REPORT}\nEOF`);
    expect(result.exitCode).toBe(1);
    expect(result.output).toContain('SETTLING');
  });

  it('still catches the same wording in a slack-reply.sh send', () => {
    const result = run(`echo '${REPORT}' | .instar/scripts/slack-reply.sh C123`);
    expect(result.exitCode).toBe(1);
    expect(result.output).toContain('SETTLING');
  });

  it.each([
    ['a pinned send chained with an operator relay', `${PINNED('ok')} ; echo '${REPORT}' | .instar/scripts/telegram-reply.sh 42`],
    ['one command that does both a /messages/send and a telegram-reply.sh', `curl -s -X POST ${HDR} --data-binary @- http://localhost:4042/messages/send <<< '${body(REPORT)}' && echo '${REPORT}' | .instar/scripts/telegram-reply.sh 42`],
    ['a /messages/send chained with an app reply route', `curl -s -X POST ${HDR} http://localhost:4042/messages/send -d '${body('ok')}' ; curl -s -X POST ${HDR} http://localhost:4042/app/session-reply -d '{"text":"${REPORT}"}'`],
    ['a local API helper send chained with a telegram reply', `node api.mjs POST /messages/send < a.json; echo '${REPORT}' | .instar/scripts/telegram-reply.sh 5`],
    ['a /messages/send on a port that is neither 4042 nor configured', `curl -s -X POST ${HDR} http://localhost:5999/messages/send -d '${body(REPORT)}'`],
  ])('still catches it on %s', (_label, cmd) => {
    const result = run(cmd);
    expect(result.exitCode).toBe(1);
    expect(result.output).toContain('SETTLING');
  });
});
