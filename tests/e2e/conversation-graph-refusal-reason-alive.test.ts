import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SecretStore } from '../../src/core/SecretStore.js';
import { SingleInstanceLock } from '../../src/core/SingleInstanceLock.js';
import { ConversationGraphDefault, graphFailureWord } from '../../src/server/ConversationGraphDefault.js';

/**
 * A machine that refuses a peer's pin request names the failing step and the kind of error in its log, and nothing else.
 * The real object answers over real HTTP. The failing step is put in by hand: no second machine is paired here.
 */
const DETAIL = '/some/folder/file.txt holds VALUE-123';
const failure = (code?: string): Error => Object.assign(new Error(`ENOENT: no such file, open ${DETAIL}`), code ? { code } : {});
type Steps = Record<'receiveToken' | 'pin' | 'storePeerToken' | 'receive', (...args: unknown[]) => unknown> & { acceptPin(native: unknown, value: unknown): unknown };

describe('a refused pin request says which step failed', () => {
  let stateDir: string; let graph: ConversationGraphDefault; let steps: Steps; let server: Server; let warned: string[];

  beforeEach(async () => {
    stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'graph-refusal-reason-'));
    warned = [];
    vi.spyOn(console, 'warn').mockImplementation((...args) => { warned.push(args.join(' ')); });
    graph = new ConversationGraphDefault({ stateDir, agentId: 'echo', instanceLock: new SingleInstanceLock({ stateDir }), secrets: new SecretStore({ stateDir, forceFileKey: true }) });
    steps = graph as unknown as Steps;
    const app = express();
    app.use(express.json());
    app.use(graph.router);
    server = await new Promise<Server>((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  });
  afterEach(async () => {
    await new Promise((resolve) => server.close(resolve));
    await graph.close();
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'graph-refusal-reason-cleanup' });
  });
  const send = async (): Promise<{ status: number; body: unknown }> => {
    const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/internal/conversation-graph-bootstrap/message`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'pin' }) });
    return { status: response.status, body: await response.json() };
  };
  const refusals = (): string[] => warned.filter((line) => line.includes('refused a peer'));

  it('logs the step and the kind once, keeps the text out of log and answer', async () => {
    steps.receiveToken = () => { throw failure('ENOENT'); };
    steps.receive = async () => steps.acceptPin({}, { pins: [] });
    const answers = [await send(), await send()];
    expect(answers).toEqual(Array(2).fill({ status: 403, body: { code: 'graph-bootstrap-peer-refused' } }));
    expect(refusals()).toEqual(['[conversation-graph] refused a peer pin request: graph-pin-read-token-enoent']);
    expect(warned.join('\n')).not.toContain('VALUE-123');
  });

  it('an error outside the steps gets its kind; a deliberate refusal keeps its own word', async () => {
    steps.receive = async () => { throw new TypeError(DETAIL); };
    await send();
    steps.receive = async () => { throw new Error('graph-bootstrap-peer-invalid'); };
    await send();
    expect(refusals().map((line) => line.split(': ')[1])).toEqual(['graph-peer-request-failed-typeerror', 'graph-bootstrap-peer-invalid']);
  });

  it('a later step names itself', () => {
    steps.receiveToken = () => 'token';
    expect(() => steps.acceptPin({}, { pins: [] })).toThrow(/^graph-pin-sync-identity-typeerror$/);
  });

  it('a kind that is not one plain word is dropped', () => {
    expect(graphFailureWord('graph-pin-write-pin', failure(DETAIL))).toBe('graph-pin-write-pin-unknown');
    expect(graphFailureWord('graph-pin-write-pin', failure())).toBe('graph-pin-write-pin-error');
    expect(graphFailureWord('graph-pin-write-pin', DETAIL)).toBe('graph-pin-write-pin-unknown');
  });
});
