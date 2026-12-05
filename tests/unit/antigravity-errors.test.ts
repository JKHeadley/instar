/**
 * Unit — antigravity-cli failure classification (spec §7).
 *
 * Every fixture below is a REAL agy 1.5.21 output captured on the Studio on
 * 2026-12-01 (scrubbed: the OAuth URL's query string is cut). The quota row
 * could not be provoked without spending the owner's allowance, so it uses
 * agy's own AGY_ERROR status vocabulary.
 */

import { describe, it, expect } from 'vitest';
import {
  agyFailureToProviderError,
  assessAgyResult,
  classifyAgyFailure,
  extractAgyResultJson,
  isShortRateLimit,
  AGY_QUOTA_RE,
  agyRateLimitResetSeconds,
  agyWallUntilMs,
  classifyAgyJobOutput,
  isAgyLaunchBlocked,
  parseAgyErrorLine,
  parseAgyResetHintSeconds,
  parsePsCpuTime,
  scrubAgyText,
  stderrHasRecordedWall,
} from '../../src/providers/adapters/antigravity-cli/errors.js';
import { AuthError, QuotaError, RateLimitError, TimeoutError, UnexpectedError } from '../../src/providers/errors.js';

const BARE_TIMEOUT_STDERR =
  'invalid value "60" for flag -print-timeout: time: missing unit in duration "60"\n' +
  'Usage of antigravity:\n  --add-dir                       Add a directory to the workspace (repeatable) (default [])\n' +
  '  --print-timeout                 Optional time limit for print mode; 0 waits until the turn completes (default 0s)\n';

const BAD_MODEL_JSON = {
  conversation_id: '',
  status: 'ERROR',
  response: '',
  error:
    'invalid model selection (--model "no-such-model-xyz" --effort ""): model no-such-model-xyz is not recognized as a known model or custom model in settings\nAvailable models:\n  Gemini 4 Neon (High)',
  duration_seconds: 0,
  num_turns: 0,
  finished_reason: 'error',
};

const AUTH_JSON = {
  conversation_id: '',
  status: 'ERROR',
  response: '',
  error: 'authentication failed or timed out',
  duration_seconds: 0,
  num_turns: 0,
  finished_reason: 'error',
};
const AUTH_STDERR =
  'Authentication required. Please visit the URL to log in:\n' +
  '  https://accounts.google.com/o/oauth2/auth?access_type=offline&client_id=1071006060591-x.apps.googleusercontent.com&code_challenge=ON4wyeDK6Azdk1WTmcZ34JSNqYGcv5Ot29Hgcl3trAA&state=pjARR60qqsg1dFbP7Jzr3A\n' +
  'Waiting for authentication (timeout 60s)...\nError: authentication timed out.\nerror: authentication failed or timed out\n';

const TIMEOUT_JSON = {
  conversation_id: '58b36916-bbc8-4b04-84a7-1a44171a1f05',
  status: 'ERROR',
  response: '',
  error: 'print timeout after 1s with the turn still in progress; the response is partial',
  duration_seconds: 0,
  num_turns: 1,
  finished_reason: 'print_timeout',
};
const TIMEOUT_STDERR =
  '[agy] print timeout after 1s with turn in progress; returning partial output\n' +
  'error: print timeout after 1s with the turn still in progress; the response is partial\n' +
  'AGY_ERROR: {"short_error":"print timeout after 1s with the turn still in progress; the response is partial","status":"DEADLINE_EXCEEDED","retryable":false,"reason":"print_timeout"}\n';

const DENIED_JSON = {
  conversation_id: '48f6ed61-4c1b-40be-81cb-1815e2777bb7',
  status: 'SUCCESS',
  response: '',
  duration_seconds: 5.7,
  num_turns: 1,
  denied_actions: [{ action: 'command', display_name: 'Bash' }],
};

const OK_JSON = {
  conversation_id: '5b8877e9-673f-480f-a2b0-cefdb5c0888e',
  status: 'SUCCESS',
  response: 'pong\n',
  duration_seconds: 4.05,
  num_turns: 1,
  usage: { input_tokens: 10320, output_tokens: 25, thinking_tokens: 23, cache_read_tokens: 0, total_tokens: 10345 },
};

describe('classifyAgyFailure — measured rows', () => {
  it('a bare-number --print-timeout is invalid-args, even though the usage dump mentions "timeout"', () => {
    expect(classifyAgyFailure(2, BARE_TIMEOUT_STDERR)).toBe('invalid-args');
  });

  it('an unknown --model is invalid-args (zero spend), not a provider error', () => {
    expect(classifyAgyFailure(1, 'error: invalid model selection ...', BAD_MODEL_JSON)).toBe('invalid-args');
  });

  it('-p followed by a flag-looking token is invalid-args', () => {
    expect(classifyAgyFailure(2, 'Error: -p took "--input-format" as its prompt, so the intended prompt was left as an argument and ignored.')).toBe('invalid-args');
  });

  it('a home with no login is auth-required — not timeout, although its text says "timed out"', () => {
    expect(classifyAgyFailure(1, AUTH_STDERR, AUTH_JSON)).toBe('auth-required');
  });

  it('a reached --print-timeout is timeout (json and stream-json result shapes)', () => {
    expect(classifyAgyFailure(3, TIMEOUT_STDERR, TIMEOUT_JSON)).toBe('timeout');
    expect(classifyAgyFailure(3, TIMEOUT_STDERR, { event: 'result', result: TIMEOUT_JSON })).toBe('timeout');
  });

  it('RESOURCE_EXHAUSTED / quota wording is quota-exhausted', () => {
    const stderr = 'AGY_ERROR: {"short_error":"Quota exceeded for model","status":"RESOURCE_EXHAUSTED","retryable":false,"reason":"quota"}';
    expect(classifyAgyFailure(1, stderr)).toBe('quota-exhausted');
    expect(classifyAgyFailure(1, '', { status: 'ERROR', error: 'HTTP 429: You have exhausted your capacity' })).toBe('quota-exhausted');
  });

  it('a missing binary is not-installed', () => {
    expect(classifyAgyFailure(127, 'spawn /opt/homebrew/bin/agy ENOENT')).toBe('not-installed');
    expect(classifyAgyFailure(null, 'spawn agy ENOENT')).toBe('not-installed');
  });

  it('a killed run (null exit) with no other signal is timeout', () => {
    expect(classifyAgyFailure(null, '')).toBe('timeout');
  });

  it('CONTROL: anything else is unknown — never success', () => {
    expect(classifyAgyFailure(1, 'panic: something odd', { status: 'ERROR', error: 'internal' })).toBe('unknown');
  });
});

describe('parseAgyErrorLine', () => {
  it('reads the structured AGY_ERROR line', () => {
    expect(parseAgyErrorLine(TIMEOUT_STDERR)).toEqual({
      shortError: 'print timeout after 1s with the turn still in progress; the response is partial',
      status: 'DEADLINE_EXCEEDED',
      retryable: false,
      reason: 'print_timeout',
    });
  });
  it('returns null when absent or malformed', () => {
    expect(parseAgyErrorLine('nothing here')).toBeNull();
    expect(parseAgyErrorLine('AGY_ERROR: {not json')).toBeNull();
  });
});

describe('assessAgyResult — exit 0 is not proof of work', () => {
  it('an auto-denied command (exit 0, SUCCESS, empty response) is denied-actions, never success', () => {
    expect(assessAgyResult(DENIED_JSON, 0)).toEqual({ outcome: 'denied-actions', actions: ['Bash'] });
  });
  it('an empty SUCCESS response is empty', () => {
    expect(assessAgyResult({ ...OK_JSON, response: '  \n' }).outcome).toBe('empty');
  });
  it('an ERROR result carries its classified kind and a scrubbed message', () => {
    const a = assessAgyResult(AUTH_JSON, 1, AUTH_STDERR);
    expect(a).toEqual({ outcome: 'error', kind: 'auth-required', message: 'authentication failed or timed out' });
  });
  it('a real answer is success', () => {
    expect(assessAgyResult(OK_JSON)).toEqual({ outcome: 'success', response: 'pong\n' });
  });
  it('garbage is unparseable', () => {
    expect(assessAgyResult('nope').outcome).toBe('unparseable');
    expect(assessAgyResult({ foo: 1 }).outcome).toBe('unparseable');
  });
});

describe('extractAgyResultJson', () => {
  it('reads the plain json envelope', () => {
    expect(extractAgyResultJson(JSON.stringify(OK_JSON))?.response).toBe('pong\n');
  });
  it('reads the LAST result event of a stream-json transcript', () => {
    const stream = [
      JSON.stringify({ event: 'init', conversation_id: 'c', init: { cwd: '/tmp' } }),
      JSON.stringify({ event: 'step_update', step: {} }),
      JSON.stringify({ event: 'result', result: OK_JSON }),
    ].join('\n');
    expect(extractAgyResultJson(stream)?.status).toBe('SUCCESS');
  });
  it('returns null for empty or truncated output', () => {
    expect(extractAgyResultJson('')).toBeNull();
    expect(extractAgyResultJson('{"event":"init"')).toBeNull();
  });
});

describe('scrubAgyText', () => {
  it('drops the OAuth URL query string and token-shaped material', () => {
    const out = scrubAgyText(`${AUTH_STDERR} ya29.a0AfB_byCDEFGHIJKLMN 1//0gABCDEFGHIJKL`);
    expect(out).not.toContain('code_challenge');
    expect(out).not.toContain('ya29.a0AfB');
    expect(out).not.toContain('1//0gABC');
    expect(out).toContain('[redacted-oauth-url]');
  });
});

describe('isShortRateLimit', () => {
  it('true only for a rate limit with a reset ≤ 30 s', () => {
    expect(isShortRateLimit('429 Too Many Requests: retry after 10s')).toBe(true);
    expect(isShortRateLimit('rate limit hit, retry in 2 minutes')).toBe(false);
    expect(isShortRateLimit('rate limit')).toBe(false); // no hint ⇒ treated as a wall
    expect(isShortRateLimit('quota exhausted, retry after 5s')).toBe(false);
  });
});

describe('agyFailureToProviderError', () => {
  it('maps onto the canonical hierarchy', () => {
    expect(agyFailureToProviderError('auth-required', 'x')).toBeInstanceOf(AuthError);
    expect(agyFailureToProviderError('quota-exhausted', 'quota exhausted')).toBeInstanceOf(QuotaError);
    expect(agyFailureToProviderError('quota-exhausted', 'rate limit')).toBeInstanceOf(RateLimitError);
    expect(agyFailureToProviderError('timeout', 'x')).toBeInstanceOf(TimeoutError);
    expect(agyFailureToProviderError('unknown', 'x')).toBeInstanceOf(UnexpectedError);
  });
});

describe('quota wording (spec §7 row 2) — agy 1.5.21 wall texts from the program strings', () => {
  const WALL_TEXTS = [
    'You have exhausted your quota on this model.',
    'Usage limit reached',
    'model gemini-4-neon-high is out of quota until 2026-12-02T09:13:33Z',
    'Your AI credits balance is too low to continue.',
    "Your organization's prepaid balance is insufficient",
  ];
  for (const text of WALL_TEXTS) {
    it(`walls on: ${text}`, () => {
      expect(classifyAgyFailure(1, '', { status: 'ERROR', error: text })).toBe('quota-exhausted');
      expect(classifyAgyFailure(1, `Error: ${text}`)).toBe('quota-exhausted');
    });
  }

  it('ADVERSARIAL: a bare "limit" never sets a quota wall', () => {
    for (const text of [
      'input exceeds the context length limit',
      'token limit reached for this request',
      'output limit',
      'limit',
    ]) {
      expect(AGY_QUOTA_RE.test(text)).toBe(false);
      expect(classifyAgyFailure(1, '', { status: 'ERROR', error: text })).toBe('unknown');
      expect(classifyAgyFailure(1, text)).toBe('unknown');
    }
  });

  it('a rate limit with no reset hint, or a long one, is not a quota wall by itself', () => {
    expect(classifyAgyFailure(1, '', { status: 'ERROR', error: 'rate limit exceeded' })).toBe('unknown');
    expect(classifyAgyFailure(1, '', { status: 'ERROR', error: '429 Too Many Requests, retry in 5 minutes' })).toBe('unknown');
  });
});

describe('short rate-limit wall (spec §7 row 3)', () => {
  it('a rate limit with a reset ≤ 30 s is quota-exhausted, walled only for the hint', () => {
    const err = '429 Too Many Requests: rate limit, retry in 12s';
    expect(classifyAgyFailure(1, '', { status: 'ERROR', error: err })).toBe('quota-exhausted');
    expect(agyRateLimitResetSeconds('', { status: 'ERROR', error: err })).toBe(12);
    expect(agyWallUntilMs('', { status: 'ERROR', error: err }, 1_000_000)).toBe(1_012_000);
  });

  it('the 30 s bound is inclusive; 31 s is not short', () => {
    expect(agyRateLimitResetSeconds('rate limit, retry after 30s')).toBe(30);
    expect(agyRateLimitResetSeconds('rate limit, retry after 31s')).toBeNull();
  });

  it('a quota wall uses its own reset hint, else the window reset, else five hours', () => {
    const now = 1_000_000;
    expect(agyWallUntilMs('You have exhausted your capacity on this model. Your quota will reset after 46m11s.', null, now))
      .toBe(now + 2771_000);
    expect(agyWallUntilMs('You have exhausted your quota on this model.', null, now, now + 60_000)).toBe(now + 60_000);
    expect(agyWallUntilMs('You have exhausted your quota on this model.', null, now)).toBe(now + 5 * 3_600_000);
    expect(agyWallUntilMs('You have exhausted your quota on this model.', null, now, now - 1)).toBe(now + 5 * 3_600_000);
  });

  it('parseAgyResetHintSeconds reads compound and spelled-out units', () => {
    expect(parseAgyResetHintSeconds('retry in 500ms')).toBe(0.5);
    expect(parseAgyResetHintSeconds('try again after 1.5 seconds')).toBe(1.5);
    expect(parseAgyResetHintSeconds('reset in 2h')).toBe(7200);
    expect(parseAgyResetHintSeconds('retry in 3 minutes')).toBe(180);
    expect(parseAgyResetHintSeconds('no hint here')).toBeNull();
  });
});

describe('launch-blocked → not-installed (spec §7 row 4)', () => {
  it('only no output + no exit + under 0.1 s CPU at 30 s classifies', () => {
    expect(isAgyLaunchBlocked({ elapsedMs: 30_000, outputBytes: 0, exited: false, cpuSeconds: 0 })).toBe(true);
    expect(isAgyLaunchBlocked({ elapsedMs: 30_000, outputBytes: 0, exited: false, cpuSeconds: 0.09 })).toBe(true);
  });

  it('silence alone never classifies', () => {
    expect(isAgyLaunchBlocked({ elapsedMs: 30_000, outputBytes: 0, exited: false, cpuSeconds: 0.1 })).toBe(false); // using CPU
    expect(isAgyLaunchBlocked({ elapsedMs: 30_000, outputBytes: 0, exited: false, cpuSeconds: null })).toBe(false); // unreadable
    expect(isAgyLaunchBlocked({ elapsedMs: 29_999, outputBytes: 0, exited: false, cpuSeconds: 0 })).toBe(false); // too early
    expect(isAgyLaunchBlocked({ elapsedMs: 30_000, outputBytes: 1, exited: false, cpuSeconds: 0 })).toBe(false); // printed
    expect(isAgyLaunchBlocked({ elapsedMs: 30_000, outputBytes: 0, exited: true, cpuSeconds: 0 })).toBe(false); // exited
  });

  it('parsePsCpuTime reads ps time formats', () => {
    expect(parsePsCpuTime('0:00.00')).toBe(0);
    expect(parsePsCpuTime('  0:01.25\n')).toBe(1.25);
    expect(parsePsCpuTime('1:02:03')).toBe(3723);
    expect(parsePsCpuTime('2-01:00:00')).toBe(2 * 86400 + 3600);
    expect(parsePsCpuTime('')).toBeNull();
    expect(parsePsCpuTime('garbage')).toBeNull();
  });
});

describe('classifyAgyJobOutput — the job wrapper\'s saved output', () => {
  const init = '{"event":"init","conversation_id":"c1","init":{"cwd":"/tmp"}}';
  it('a success is null (nothing to do)', () => {
    const out = `${init}\n{"event":"result","result":{"status":"SUCCESS","response":"done"}}`;
    expect(classifyAgyJobOutput(out, 0)).toBeNull();
  });

  it('denied_actions is booked not-done (spec §4.2)', () => {
    const out = `${init}\n{"event":"result","result":{"status":"SUCCESS","response":"","denied_actions":[{"action":"command"}]}}`;
    expect(classifyAgyJobOutput(out, 0)).toBe('denied-actions');
  });

  it('a quota wall is quota-exhausted', () => {
    const out = `${init}\n{"event":"result","result":{"status":"ERROR","error":"You have exhausted your quota on this model."}}\n` +
      'AGY_ERROR: {"short_error":"quota","status":"RESOURCE_EXHAUSTED","retryable":false,"reason":"quota"}';
    expect(classifyAgyJobOutput(out, 1)).toBe('quota-exhausted');
  });

  it('ADVERSARIAL: the model\'s own text mentioning "quota" never walls the account', () => {
    const out = `${init}\n{"event":"step_update","step":{"text":"Checked the quota dashboard; usage limit is fine"}}\n` +
      '{"event":"result","result":{"status":"ERROR","error":"internal"}}';
    expect(classifyAgyJobOutput(out, 1)).toBe('unknown');
  });
});

describe('D9: quota is classified from the structured error; raw stderr only from recorded texts', () => {
  it('raw stderr naming "quota" or RESOURCE_EXHAUSTED without the AGY_ERROR envelope is NOT a wall', () => {
    expect(classifyAgyFailure(1, 'warning: checking quota before the run')).toBe('unknown');
    expect(classifyAgyFailure(1, 'upstream said RESOURCE_EXHAUSTED somewhere in a log line')).toBe('unknown');
    expect(classifyAgyFailure(1, 'the model wrote: your quota is exhausted')).toBe('unknown');
  });

  it('the same words in the structured envelope or the JSON error ARE a wall', () => {
    expect(classifyAgyFailure(1, 'AGY_ERROR: {"short_error":"x","status":"RESOURCE_EXHAUSTED","retryable":false,"reason":"quota"}')).toBe('quota-exhausted');
    expect(classifyAgyFailure(1, '', { status: 'ERROR', error: 'quota exhausted' })).toBe('quota-exhausted');
  });

  it('a recorded wall text in raw stderr is a wall; a near-miss is not', () => {
    expect(stderrHasRecordedWall('Error: model gemini-4-neon-high is out of quota until 2026-12-02T09:13:33Z')).toBe(true);
    expect(stderrHasRecordedWall('Error: you have exhausted your quota on this model')).toBe(false); // case and stop differ
    expect(classifyAgyFailure(1, 'Error: Usage limit reached')).toBe('quota-exhausted');
  });

  it('D70: when agy gave a structured error, quoted wall wording in raw output never decides', () => {
    const toolEcho = 'tool output: You have exhausted your quota on this model. (other@example.com)';
    expect(classifyAgyFailure(1, toolEcho, { status: 'ERROR', error: 'internal' })).toBe('unknown');
    expect(classifyAgyFailure(1, `${toolEcho}\nAGY_ERROR: {"short_error":"internal","status":"INTERNAL","retryable":false,"reason":"internal"}`)).toBe('unknown');
    // no structured error at all → the recorded wall text still counts (D9)
    expect(classifyAgyFailure(1, 'You have exhausted your quota on this model.')).toBe('quota-exhausted');
    // the structured error itself names the wall → wall
    expect(classifyAgyFailure(1, '', { status: 'ERROR', error: 'You have exhausted your quota on this model.' })).toBe('quota-exhausted');
  });

  it('a short rate limit counts only from the structured error, never from raw stderr', () => {
    expect(classifyAgyFailure(1, '429 Too Many Requests: rate limit, retry in 12s')).toBe('unknown');
    expect(classifyAgyFailure(1, '', { status: 'ERROR', error: '429 Too Many Requests: rate limit, retry in 12s' })).toBe('quota-exhausted');
  });
});
