/**
 * Layer 1a tests — telegram-reply.sh port resolution and X-Instar-AgentId header.
 *
 * Spec: docs/specs/telegram-delivery-robustness.md § Layer 1a.
 *
 * Resolution order (env > config, else refused: no default port) plus mandatory
 * `X-Instar-AgentId` header sourced from `.instar/config.json#projectName`.
 *
 * The originating incident was: when INSTAR_PORT is unset and the script
 * defaults to 4040, the request hits a *different* agent's server (port
 * collision). These tests pin the new resolution order and the header
 * payload, so a future regression cannot silently re-introduce that path.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn } from 'node:child_process';
import { createServer, type Server, type IncomingMessage } from 'node:http';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { CURL_STUB_PRELUDE } from '../helpers/curlStubPrelude.js';
import { waitDeadlineMs } from '../helpers/loadScale.js';
import { writeStandInScript } from '../helpers/standInScript.js';

const SCRIPT_PATH = path.join(process.cwd(), 'src/templates/scripts/telegram-reply.sh');

interface CapturedRequest {
  port: number;
  agentIdHeader: string | undefined;
  authHeader: string | undefined;
  body: string;
}

interface MockServer {
  port: number;
  close: () => Promise<void>;
  lastRequest: () => CapturedRequest | null;
  reset: () => void;
}

async function startMockServer(): Promise<MockServer> {
  let last: CapturedRequest | null = null;
  const server: Server = createServer((req: IncomingMessage, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const addr = server.address();
      const port = addr && typeof addr !== 'string' ? addr.port : 0;
      last = {
        port,
        agentIdHeader: req.headers['x-instar-agentid'] as string | undefined,
        authHeader: req.headers['authorization'] as string | undefined,
        body: Buffer.concat(chunks).toString('utf-8'),
      };
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ok: true }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('bad address');
  return {
    port: addr.port,
    async close() {
      await new Promise<void>((r) => server.close(() => r()));
    },
    lastRequest() {
      return last;
    },
    reset() {
      last = null;
    },
  };
}

interface RunOpts {
  envPort?: string;
  configPort?: number;
  authToken?: string;
  agentId?: string;
  args?: string[];
  stdin?: string;
  /** When true, do NOT write a config.json. */
  noConfig?: boolean;
  /** Extra top-level config fields, e.g. a LIST-valued `messaging` (the real shape). */
  extraConfig?: Record<string, unknown>;
  /** Write these exact bytes as config.json instead of building one. */
  rawConfig?: string;
  /** Replace curl with a stub that prints its argv and fails (proves no request ran). */
  stubCurl?: boolean;
}

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
  cwd: string;
  /** True when the curl stub ran at all (it writes a marker file first). */
  curlRan: boolean;
}

async function runScript(opts: RunOpts): Promise<RunResult> {
  const tmpCwd = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-reply-port-'));
  if (!opts.noConfig) {
    const cfgDir = path.join(tmpCwd, '.instar');
    fs.mkdirSync(cfgDir, { recursive: true });
    const cfg: Record<string, unknown> = {};
    if (opts.configPort !== undefined) cfg.port = opts.configPort;
    if (opts.authToken !== undefined) cfg.authToken = opts.authToken;
    if (opts.agentId !== undefined) cfg.projectName = opts.agentId;
    Object.assign(cfg, opts.extraConfig ?? {});
    fs.writeFileSync(path.join(cfgDir, 'config.json'), opts.rawConfig ?? JSON.stringify(cfg));
  }
  const env: NodeJS.ProcessEnv = { PATH: process.env.PATH };
  if (opts.stubCurl) {
    const bin = path.join(tmpCwd, 'bin');
    fs.mkdirSync(bin);
    const curl = path.join(bin, 'curl');
    const marker = path.join(tmpCwd, 'curl-ran');
    writeStandInScript(curl, CURL_STUB_PRELUDE + `: > '${marker}'\n` + 'printf "%s\\n" "$@" >&2\nexit 7\n');
    env.PATH = `${bin}:${env.PATH}`;
  }
  if (opts.envPort !== undefined) env.INSTAR_PORT = opts.envPort;
  return await new Promise<RunResult>((resolve, reject) => {
    const proc = spawn('bash', [SCRIPT_PATH, ...(opts.args ?? ['42'])], {
      cwd: tmpCwd,
      env,
    });
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (d) => {
      stdout += d.toString();
    });
    proc.stderr.on('data', (d) => {
      stderr += d.toString();
    });
    proc.on('error', reject);
    const kill = setTimeout(() => {
      proc.kill('SIGKILL');
      reject(new Error('script hung'));
    }, waitDeadlineMs(20_000));
    proc.on('close', (status) => {
      clearTimeout(kill);
      resolve({ status, stdout, stderr, cwd: tmpCwd, curlRan: fs.existsSync(path.join(tmpCwd, 'curl-ran')) });
    });
    proc.stdin.write(opts.stdin ?? 'hello\n');
    proc.stdin.end();
  }).finally(() => {
    SafeFsExecutor.safeRmSync(tmpCwd, {
      recursive: true,
      force: true,
      operation: 'tests/unit/telegram-reply-port-resolution.test.ts',
    });
  });
}

describe('telegram-reply.sh — port resolution', () => {
  let mockA: MockServer;
  let mockB: MockServer;

  beforeAll(async () => {
    mockA = await startMockServer();
    mockB = await startMockServer();
  });
  afterAll(async () => {
    await mockA.close();
    await mockB.close();
  });

  it('reads `port` from .instar/config.json when INSTAR_PORT is absent', async () => {
    mockA.reset();
    mockB.reset();
    const result = await runScript({
      configPort: mockA.port,
      authToken: 't',
      agentId: 'agent-A',
    });
    expect(result.status).toBe(0);
    expect(mockA.lastRequest()).not.toBeNull();
    expect(mockB.lastRequest()).toBeNull();
    expect(mockA.lastRequest()!.agentIdHeader).toBe('agent-A');
  });

  it('INSTAR_PORT env var wins over config.json port', async () => {
    mockA.reset();
    mockB.reset();
    // config points at A; env points at B → request hits B.
    const result = await runScript({
      envPort: String(mockB.port),
      configPort: mockA.port,
      authToken: 't',
      agentId: 'agent-A',
    });
    expect(result.status).toBe(0);
    expect(mockA.lastRequest()).toBeNull();
    expect(mockB.lastRequest()).not.toBeNull();
  });

  it('refuses before any request when neither env nor config names a port (no default port)', async () => {
    for (const opts of [{ noConfig: true }, { agentId: 'echo' }]) {
      const result = await runScript({ ...opts, stubCurl: true });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('NOT SENT');
      expect(result.curlRan).toBe(false);
    }
  });

  it('reads port and agent id when config.messaging is a LIST of adapters (the real shape), with no INSTAR_PORT', async () => {
    mockA.reset();
    const result = await runScript({
      configPort: mockA.port, agentId: 'echo', authToken: 'tok',
      extraConfig: { messaging: [{ type: 'telegram', enabled: true }, { type: 'slack', enabled: false }] },
    });
    expect(result.stderr).not.toMatch(/falling back to 4040/i);
    expect(result.status).toBe(0);
    const req = mockA.lastRequest();
    expect(req).not.toBeNull();
    expect(req!.port).toBe(mockA.port);
    expect(req!.agentIdHeader).toBe('echo');
    expect(req!.authHeader).toBe('Bearer tok');
  });

  it('a messaging object whose outboundAdvisory is not an object still keeps the port and agent id', async () => {
    mockA.reset();
    const result = await runScript({
      configPort: mockA.port, agentId: 'echo', authToken: 'tok',
      extraConfig: { messaging: { outboundAdvisory: ['not', 'an', 'object'] } },
    });
    expect(result.status).toBe(0);
    expect(mockA.lastRequest()!.agentIdHeader).toBe('echo');
  });

  it('a config.json that exists but cannot be read is refused before any request when INSTAR_PORT is absent', async () => {
    for (const rawConfig of ['{not json', '[1, 2]']) {
      const result = await runScript({ rawConfig, stubCurl: true });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('NOT SENT');
      expect(result.stderr).not.toMatch(/falling back to 4040/i);
      expect(result.curlRan).toBe(false);
    }
  });

  it('a config.json that cannot be read sends to the session port INSTAR_PORT, and says so on stderr', async () => {
    mockB.reset();
    const result = await runScript({ rawConfig: '{not json', envPort: String(mockB.port) });
    expect(result.status).toBe(0);
    expect(mockB.lastRequest()).not.toBeNull();
    expect(result.stderr).toContain('config unreadable; using the session port');
  });

  it('refuses before any request when the port is not a decimal 1-65535, from either source', async () => {
    const cases: RunOpts[] = [
      { configPort: 0 as number },
      { configPort: 70000 },
      { extraConfig: { port: '4042/evil?x=' } },
      { extraConfig: { port: true } },
      { extraConfig: { port: 4042.5 } },
      { extraConfig: { port: '04042' } },
      { envPort: 'localhost:1@other' },
      { envPort: '65536' },
      { envPort: '0' },
    ];
    for (const c of cases) {
      const result = await runScript({ ...c, agentId: 'echo', authToken: 'tok', stubCurl: true });
      expect(result.status, JSON.stringify(c)).toBe(1);
      expect(result.stderr).toContain('NOT SENT');
      expect(result.curlRan, JSON.stringify(c)).toBe(false);
    }
  });

  it('sends X-Instar-AgentId header sourced from config.projectName', async () => {
    mockA.reset();
    const result = await runScript({
      configPort: mockA.port,
      authToken: 'tok',
      agentId: 'echo',
    });
    expect(result.status).toBe(0);
    const req = mockA.lastRequest()!;
    expect(req.agentIdHeader).toBe('echo');
    expect(req.authHeader).toBe('Bearer tok');
  });

  it('omits X-Instar-AgentId when projectName is absent (graceful degradation)', async () => {
    mockA.reset();
    const result = await runScript({
      configPort: mockA.port,
      authToken: 'tok',
      // no agentId
    });
    expect(result.status).toBe(0);
    const req = mockA.lastRequest()!;
    expect(req.agentIdHeader).toBeUndefined();
  });

  it('decodes --stdin-base64 so shell-sensitive and heredoc-delimiter text is sent literally', async () => {
    mockA.reset();
    const message = [
      'literal shell syntax: $(date) `whoami` "$TOKEN"',
      'EOF',
      'JSON-ish braces: {"ok": true}',
    ].join('\n');
    const result = await runScript({
      configPort: mockA.port,
      authToken: 'tok',
      agentId: 'echo',
      args: ['--stdin-base64', '42'],
      stdin: Buffer.from(message, 'utf-8').toString('base64'),
    });
    expect(result.status).toBe(0);
    const req = mockA.lastRequest()!;
    expect(JSON.parse(req.body).text).toBe(message);
  });
});
