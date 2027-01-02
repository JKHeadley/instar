/**
 * Relay-hop kind forwarding (spec outbound-jargon-filepath-gap §2.5):
 * a relayed automated send must arrive at the holder with the kind
 * metadata intact — relayOutbound includes `metadata` in the POST body,
 * and a metadata-less relay produces the identical legacy body.
 */

import { describe, it, expect, vi } from 'vitest';
import { relayOutbound } from '../../src/core/TelegramRelay.js';

function deps(fetchImpl: typeof fetch) {
  return {
    leaseHolder: () => 'm_holder',
    selfMachineId: 'm_self',
    peerUrl: () => 'http://holder.test:4042',
    authToken: 'tok',
    timeoutMs: 2000,
    fetchImpl,
    log: () => {},
  };
}

describe('relayOutbound — kind metadata survives the hop', () => {
  it('returns the reason when only the holder knows someone is waiting', async () => {
    const result = await relayOutbound(42, 'The shelves are dry.', { silent: true, kindMetadata: { quiet: true } },
      deps(async () => new Response(JSON.stringify({ messageId: 7, destinationStoreConfirmed: true, quietIgnored: 'reply' }))));
    expect(result).toMatchObject({ messageId: 7, quietIgnored: 'reply' });
  });

  it('forwards metadata in the holder POST body', async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true, messageId: 9, destinationStoreConfirmed: true }), { status: 200 }),
    ) as unknown as typeof fetch;

    const kindMetadata = {
      messageKind: 'automated',
      senderClass: 'llm-session',
      jobSlug: 'evolution-overdue-check',
      advisoryAck: true,
      advisoryCodes: ['RAW_FILE_PATH'],
    };
    const result = await relayOutbound(12476, 'queued reminder', { kindMetadata }, deps(fetchImpl));
    expect(result).toEqual({ messageId: 9, topicId: 12476, destinationStoreConfirmed: true });

    const [, init] = (fetchImpl as ReturnType<typeof vi.fn>).mock.calls[0];
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body.metadata).toEqual(kindMetadata);
    expect(body.text).toBe('queued reminder');
  });

  it('names the answer buttons only when the holder says it put them on', async () => {
    const relay = (over: Record<string, unknown>) => relayOutbound(7, 'Buy a new lamp?', { kindMetadata: { answers: ['yes', 'no'] } },
      deps((async () => new Response(JSON.stringify({ ok: true, messageId: 9, destinationStoreConfirmed: true, ...over }), { status: 200 })) as unknown as typeof fetch));
    expect(await relay({ answers: ['yes', 'no'] })).toMatchObject({ messageId: 9, answers: ['yes', 'no'] });
    for (const older of [{}, { answers: [] }]) expect(await relay(older)).toEqual({ messageId: 9, topicId: 7, destinationStoreConfirmed: true });
  });

  it('no metadata → identical legacy body (no metadata key)', async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true, messageId: 3, destinationStoreConfirmed: true }), { status: 200 }),
    ) as unknown as typeof fetch;

    await relayOutbound(12476, 'plain reply', undefined, deps(fetchImpl));
    const [, init] = (fetchImpl as ReturnType<typeof vi.fn>).mock.calls[0];
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body).toEqual({ text: 'plain reply' });
  });

  it('carries structural provenance independently of message kind', async () => {
    // The holder MUST confirm the destination store: without
    // `destinationStoreConfirmed: true` relayOutbound returns null, and a
    // body-only assertion would pass while proving no delivery at all.
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true, messageId: 4, destinationStoreConfirmed: true }), { status: 200 }),
    ) as unknown as typeof fetch;

    const result = await relayOutbound(12476, 'direct adapter alert', { provenance: 'automation' }, deps(fetchImpl));
    expect(result).toEqual({ messageId: 4, topicId: 12476, destinationStoreConfirmed: true });

    const [, init] = (fetchImpl as ReturnType<typeof vi.fn>).mock.calls[0];
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body.metadata).toEqual({ provenance: 'automation' });
  });

  it('returns null when the holder does NOT confirm the destination store', async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true, messageId: 4 }), { status: 200 }),
    ) as unknown as typeof fetch;

    const result = await relayOutbound(12476, 'unconfirmed alert', { provenance: 'automation' }, deps(fetchImpl));
    expect(result).toBeNull();
  });
});
