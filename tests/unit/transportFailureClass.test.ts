import net from 'node:net';
import { describe, expect, it } from 'vitest';
import { transportFailureClass } from '../../src/core/transportFailureClass.js';
import { GraphWitnessClient } from '../../src/core/GraphWitnessClient.js';

// 12 Dec 2026 main checks: graph files failed with a bare `TypeError: fetch failed` (witness client)
// or `graph-peer-unavailable` (peer request), which cannot tell a timeout from a reset. A fixed label
// now names the cause, and never carries the error's own text.
const withCause = (code: string) => Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error(`secret ${code} text`), { code }) });

describe('transportFailureClass', () => {
  it('maps timeouts, aborts and the socket codes to fixed labels', () => {
    expect(transportFailureClass(Object.assign(new Error('x'), { name: 'TimeoutError' }))).toBe('timeout');
    expect(transportFailureClass(Object.assign(new Error('x'), { name: 'AbortError' }))).toBe('aborted');
    expect(transportFailureClass(withCause('ECONNRESET'))).toBe('reset');
    expect(transportFailureClass(withCause('UND_ERR_SOCKET'))).toBe('reset');
    expect(transportFailureClass(withCause('ECONNREFUSED'))).toBe('refused');
    expect(transportFailureClass(withCause('ENOTFOUND'))).toBe('unreachable');
    expect(transportFailureClass(withCause('UND_ERR_CLOSED'))).toBe('closed');
    expect(transportFailureClass(withCause('UND_ERR_HEADERS_TIMEOUT'))).toBe('timeout');
  });
  it('anything else is "other", including a non-error and an unknown code', () => {
    expect(transportFailureClass(withCause('EWHATEVER'))).toBe('other');
    expect(transportFailureClass(new TypeError('fetch failed'))).toBe('other');
    expect(transportFailureClass('a string')).toBe('other');
    expect(transportFailureClass(null)).toBe('other');
  });
});

describe('GraphWitnessClient transport failure', () => {
  it('a refused connection stays a TypeError "fetch failed" and names its cause with a fixed label', async () => {
    const port = await new Promise<number>((resolve) => {
      const s = net.createServer().listen(0, '127.0.0.1', () => { const p = (s.address() as net.AddressInfo).port; s.close(() => resolve(p)); });
    });
    const client = new GraphWitnessClient({ baseUrl: `http://127.0.0.1:${port}`, allowLoopbackHttpForTests: true, agentId: 'echo',
      bearerToken: 't', witnessId: 'w', witnessPublicKey: 'k', expectedFailureDomain: 'd', timeoutMs: 5000 });
    const error = await client.verifyRemote().then(() => null, (e: unknown) => e);
    expect(error).toBeInstanceOf(TypeError);
    expect((error as Error).message).toBe('fetch failed: witness transport refused');
    expect(((error as Error).cause as { cause?: { code?: string } })?.cause?.code).toBe('ECONNREFUSED');
  });
});
