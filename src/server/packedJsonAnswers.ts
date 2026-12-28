/**
 * Sends a finished JSON answer gzip-packed to a caller that accepts it. Machines of one agent ask
 * each other all day, and such answers shrink to about a sixth.
 *
 * Only the bytes on the wire change: whatever was signed or hashed was made from the plain JSON before,
 * and the caller's HTTP client unpacks before anybody reads. Left as they are: streams, files and
 * downloads, small answers, error answers (the same-network listener reads their reason), and answers
 * with a strong ETag, which names exact bytes.
 */
import zlib from 'node:zlib';
import type { Request, Response, NextFunction } from 'express';

export const PACK_FROM_BYTES = 1024;
const ONE_PIECE_BYTES = 1024 * 1024;
/** Packing shares its threads with file access: behind a hanging disk the plain answer goes out after this time. */
const PACK_WITHIN_MS = 1_000;
const JSON_TYPE = /^application\/(?:json|[\w.-]+\+json)\s*(?:;|$)/i;
const LEAVE_WITH = ['content-encoding', 'content-disposition', 'content-range', 'transfer-encoding'];

function packable(req: Request, res: Response): boolean {
  return !res.headersSent && req.method !== 'HEAD' && res.statusCode >= 200 && res.statusCode < 300
    && res.statusCode !== 204 && res.statusCode !== 206 && JSON_TYPE.test(String(res.getHeader('content-type') ?? ''))
    && !LEAVE_WITH.some((name) => res.hasHeader(name)) && !String(res.getHeader('etag') ?? '').startsWith('"');
}

/** From here on the answer counts as given: timeouts and late handlers are told so, and cannot reach the connection. */
function holdAsAnswered(res: Response): () => void {
  const held: Record<string, PropertyDescriptor> = {
    headersSent: { get: () => true },
    writableEnded: { get: () => true },
    writeHead: { value: () => { throw Object.assign(new Error('Cannot write headers after they are sent to the client'), { code: 'ERR_HTTP_HEADERS_SENT' }); } },
    write: { value: () => true },
    flushHeaders: { value: () => undefined },
  };
  const before = Object.keys(held).map((name) => [name, Object.getOwnPropertyDescriptor(res, name)] as const);
  for (const [name, own] of Object.entries(held)) Object.defineProperty(res, name, { ...own, configurable: true });
  return () => {
    for (const [name, own] of before) {
      if (own) Object.defineProperty(res, name, own);
      else Reflect.deleteProperty(res, name);
    }
  };
}

export function packedJsonAnswers(req: Request, res: Response, next: NextFunction): void {
  const end = res.end as (...args: unknown[]) => Response;
  let packing = false;
  res.end = ((...args: unknown[]): Response => {
    if (packing) return res; // the answer is under way; a second one is dropped, as after any sent answer
    const [chunk, encoding] = args;
    const plain = typeof chunk === 'string' ? Buffer.from(chunk, typeof encoding === 'string' ? encoding as BufferEncoding : 'utf8') : chunk;
    if (!(plain instanceof Uint8Array) || plain.byteLength < PACK_FROM_BYTES || !packable(req, res)) return end.apply(res, args);
    res.vary('Accept-Encoding');
    if (!req.acceptsEncodings('gzip')) return end.apply(res, args);

    packing = true;
    const { statusCode } = res;
    const headers = res.getHeaders();
    const release = holdAsAnswered(res);
    let sent = false;
    const send = (packed: Buffer | null): void => {
      if (sent) return;
      sent = true;
      clearTimeout(late);
      release();
      if (res.destroyed) return;
      res.statusCode = statusCode; // what a late handler changed meanwhile does not count
      for (const name of res.getHeaderNames()) if (!(name in headers)) res.removeHeader(name);
      for (const [name, value] of Object.entries(headers)) if (value !== undefined) res.setHeader(name, value);
      const smaller = packed !== null && packed.byteLength < plain.byteLength;
      if (smaller) res.setHeader('Content-Encoding', 'gzip');
      const body = smaller ? packed : plain;
      res.setHeader('Content-Length', body.byteLength);
      end.call(res, body, args.find((arg) => typeof arg === 'function'));
    };
    const late = setTimeout(() => send(null), PACK_WITHIN_MS);
    // Off the main thread, and handed back in one piece: every further piece would wake the main thread again
    // (Node's 16 KB pieces cost it three times as much for a 4 MB answer). A failure sends the plain answer.
    const chunkSize = Math.min(ONE_PIECE_BYTES, Math.max(16 * 1024, plain.byteLength));
    try { zlib.gzip(plain, { level: zlib.constants.Z_BEST_SPEED, chunkSize }, (error, packed) => send(error ? null : packed)); }
    catch { send(null); } // @silent-fallback-ok: the caller gets the same answer unpacked
    return res;
  }) as typeof res.end;
  next();
}
