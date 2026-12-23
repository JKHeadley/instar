/** The Studio owns the allocation. A paired worker can address only a booked local listener. */
import { sign } from 'node:crypto';
import { isUtf8 } from 'node:buffer';
import { lstatSync, readFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { join } from 'node:path';
import type { RequestHandler } from 'express';
import { rentalDiagnostic } from '../localVerify/rentalDiagnostics.js';
import { requestDigest } from '../localVerify/peerResultSignature.js';
import type { MachineAuthContext } from './machineAuth.js';

export const rentalRoute = '/local-verify/rental/v1';

function listener(stateDir: string, mini: string) {
  const dir = join(stateDir, 'state', 'local-verify');
  const file = join(dir, 'rental-controller.json');
  const socket = join(dir, 'rental.sock');
  const uid = process.getuid?.();
  for (const item of [stateDir, join(stateDir, 'state'), dir, file, socket]) {
    const st = lstatSync(item);
    if (st.uid !== uid || (st.mode & 0o022) ||
      (item === file ? (!st.isFile() || st.size > 4096 || st.nlink !== 1 || (st.mode & 0o077)) :
        item === socket ? (!st.isSocket() || (st.mode & 0o777) !== 0o600) : !st.isDirectory())) throw Error('Invalid controller');
  }
  const raw = readFileSync(file, 'utf8');
  const config = JSON.parse(raw);
  if (config.v !== 1 || config.mini !== mini) throw Error('Inactive worker');
  const st = lstatSync(socket);
  return { socket, dev: st.dev, ino: st.ino, raw };
}

class ListenerFailure extends Error {
  constructor(readonly code: 'request-size' | 'timeout' | 'socket' | 'closed' | 'reply-size' | 'frame' | 'json') { super(); }
}

function exchange(path: string, message: unknown): Promise<unknown> {
  const line = JSON.stringify(message) + '\n';
  if (Buffer.byteLength(line) > 8 * 1024 * 1024) throw new ListenerFailure('request-size');
  return new Promise((resolve, reject) => {
    const client = createConnection(path);
    const parts: Buffer[] = [];
    let size = 0;
    const stop = (reason: ListenerFailure['code']) => { client.destroy(); reject(new ListenerFailure(reason)); };
    const deadline = setTimeout(() => stop('timeout'), 55000);
    client.once('connect', () => client.write(line));
    client.once('error', () => stop('socket'));
    client.once('close', () => { clearTimeout(deadline); reject(new ListenerFailure('closed')); });
    client.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > 128 * 1024 * 1024) return stop('reply-size');
      parts.push(chunk);
    });
    // The one-shot listener ends the stream after exactly one complete line.
    // A partial reply, reset, or second frame cannot become a signed settlement.
    client.once('end', () => {
      try {
        const reply = Buffer.concat(parts);
        if (!reply.length || !isUtf8(reply) || reply.indexOf(10) !== reply.length - 1) return stop('frame');
        resolve(JSON.parse(reply.toString('utf8')));
        client.destroy();
      } catch { stop('json'); }
    });
  });
}

export function rentalController(ctx: { stateDir?: string; localMachineId: string; localSigningKeyPem: string }): RequestHandler {
  return async (req, res) => {
    const start = performance.now();
    const mini = (req as typeof req & { machineAuth?: MachineAuthContext }).machineAuth?.machineId;
    const studio = ctx.localMachineId;
    const nonce = req.headers['x-nonce'];
    const body = req.body;
    const op = ['prepare', 'run', 'status', 'settlement'].find(name => name === body?.message?.op);
    const record = (status: number, stage: string, reason: string) => {
      if (ctx.stateDir) rentalDiagnostic(join(ctx.stateDir, 'state', 'local-verify'), start,
        { op: op ?? 'unknown', status, stage, reason });
    };
    if (!ctx.stateDir || !mini || mini === studio || typeof nonce !== 'string' || !nonce ||
        body?.route !== rentalRoute || body?.studio !== studio ||
        !op) {
      record(403, 'request', 'invalid');
      res.sendStatus(403);
      return;
    }
    let stage = 'listener';
    try {
      const before = listener(ctx.stateDir, mini);
      stage = 'exchange';
      const result = await exchange(before.socket, body.message);
      stage = 'recheck';
      const after = listener(ctx.stateDir, mini);
      if (after.dev !== before.dev || after.ino !== before.ino || after.raw !== before.raw) throw Error('Booking changed');
      stage = 'sign';
      const payload = Buffer.from('rental-controller-v1\n' + requestDigest({ mini, studio, nonce, body, result }));
      const signature = sign(null, payload, ctx.localSigningKeyPem).toString('base64');
      stage = 'reply';
      res.setHeader('Cache-Control', 'no-store');
      res.json({ result, signature });
      record(200, stage, 'ok');
    } catch (error) {
      record(409, stage, error instanceof ListenerFailure ? error.code : 'failed');
      res.sendStatus(409);
    }
  };
}
