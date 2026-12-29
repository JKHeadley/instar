/** Who can read a Git address: the answers of a Git server, given by a made-up fetch. */
import { describe, expect, it } from 'vitest';
import { gitAddressReaders } from '../../src/core/gitAddressReaders.js';

const GIT = 'application/x-git-upload-pack-advertisement';
const asked: string[] = [];
const server = (status: number, type = 'text/html') => (async (url: string) => { asked.push(url); return new Response('made up', { status, headers: { 'content-type': type } }); }) as unknown as typeof fetch;

describe('who can read a Git address', () => {
  it('only a clear answer of the Git server counts', async () => {
    const at = 'https://example.invalid/made-up/copy.git';
    expect(await gitAddressReaders(at, server(200, GIT))).toBe('anyone');
    expect(await gitAddressReaders(at, server(401))).toBe('signed-in');
    expect(await gitAddressReaders(at, server(301))).toBe('moved');
    // A page that says 200 to everything and a missing address tell nothing.
    for (const answer of [server(200), server(404), server(403)]) expect(await gitAddressReaders(at, answer)).toBe('unknown');
  });

  it('a limit, a broken server and no connection are an answer that is only missing now', async () => {
    const at = 'https://example.invalid/made-up/copy.git';
    for (const answer of [server(429), server(500), server(503)]) expect(await gitAddressReaders(at, answer)).toBe('unreachable');
    const fails = (err: unknown) => (async () => { throw err; }) as unknown as typeof fetch;
    const broken = (code: string) => fails(Object.assign(new TypeError('fetch failed'), { cause: { code } }));
    for (const answer of [fails(new DOMException('made up', 'TimeoutError')), broken('ENETUNREACH'), broken('ENOTFOUND'), broken('UND_ERR_CONNECT_TIMEOUT')]) expect(await gitAddressReaders(at, answer)).toBe('unreachable');
    // A certificate that does not fit, and whatever nobody thought of, are no missing answer.
    for (const answer of [broken('CERT_HAS_EXPIRED'), broken('UNABLE_TO_VERIFY_LEAF_SIGNATURE'), fails(new Error('made up'))]) expect(await gitAddressReaders(at, answer)).toBe('unknown');
  });

  it('asks exactly what Git asks for at a web address, sends no name or key along, and takes no web answer for another ssh server', async () => {
    asked.length = 0;
    for (const remote of ['https://github.com/made-up/copy.git', 'https://someone:not-a-real-key@github.com/made-up/copy.git', 'https://github.com/made-up/copy.git/', 'git@github.com:made-up/copy.git', 'ssh://git@github.com:22/made-up/copy']) expect(await gitAddressReaders(remote, server(401))).toBe('signed-in');
    expect(new Set(asked)).toEqual(new Set(['https://github.com/made-up/copy.git/info/refs?service=git-upload-pack']));
    asked.length = 0;
    for (const remote of ['git@my-github:made-up/copy.git', 'ssh://git@garden-shed/copy.git', 'ssh://git@github.com:2222/made-up/copy.git', 'git@github.com:made-up/../copy.git', 'https://example.invalid/copy.git?made=up', 'not an address']) expect(await gitAddressReaders(remote, server(401))).toBe('unknown');
    expect(asked).toEqual([]);
  });
});
