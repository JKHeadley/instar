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
    // A page that says 200 to everything, a missing address, a limit and a broken server tell nothing.
    expect(await gitAddressReaders(at, server(301))).toBe('moved');
    for (const answer of [server(200), server(404), server(403), server(429), server(500)]) expect(await gitAddressReaders(at, answer)).toBe('unknown');
    expect(await gitAddressReaders(at, (async () => { throw new Error('no network'); }) as unknown as typeof fetch)).toBe('unknown');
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
