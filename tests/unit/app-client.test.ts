import { describe, it, expect } from 'vitest';
import { readAppClient } from '../../src/core/appClient.js';

describe('readAppClient', () => {
  it('reads valid ios and macos client metadata', () => {
    expect(readAppClient({ appClient: { platform: 'ios', version: '1.2.3', build: '401' } })).toEqual({
      platform: 'ios',
      version: '1.2.3',
      build: '401',
    });
    expect(readAppClient({ appClient: { platform: 'macos', version: '2.0', build: '402.1.0' } })).toEqual({
      platform: 'macos',
      version: '2.0',
      build: '402.1.0',
    });
    expect(readAppClient({ appClient: { version: '123456789012.123456789012.123456789012', build: '9' } })).toEqual({
      version: '123456789012.123456789012.123456789012',
      build: '9',
    });
  });

  it('judges each field alone and omits bad or extra fields', () => {
    const partial = readAppClient({
      appClient: { platform: 'android', version: '1.2.3', build: 'bad-build', extra: 'ignored' },
    });
    expect(partial).toEqual({ version: '1.2.3' });
    expect(Object.keys(partial!)).toEqual(['version']);

    expect(readAppClient({ appClient: { platform: 'ios', version: '1.2.3.4', build: '405' } })).toEqual({
      platform: 'ios',
      build: '405',
    });
    expect(readAppClient({ appClient: { platform: 'iOS', version: 'v1.2', build: '406' } })).toEqual({
      build: '406',
    });
  });

  it('returns undefined when absent, non-object, or nothing is valid', () => {
    expect(readAppClient(undefined)).toBeUndefined();
    expect(readAppClient(null)).toBeUndefined();
    expect(readAppClient(42)).toBeUndefined();
    expect(readAppClient('ios')).toBeUndefined();
    expect(readAppClient(true)).toBeUndefined();
    expect(readAppClient([])).toBeUndefined();
    expect(readAppClient({})).toBeUndefined();
    expect(readAppClient({ appClient: null })).toBeUndefined();
    expect(readAppClient({ appClient: [] })).toBeUndefined();
    expect(readAppClient({ appClient: 123 })).toBeUndefined();
    expect(readAppClient({ appClient: '1.2.3' })).toBeUndefined();
    expect(readAppClient({ appClient: {} })).toBeUndefined();
    expect(readAppClient({ appClient: { platform: 'web', version: '', build: '1234567890123' } })).toBeUndefined();
    expect(readAppClient({ appClient: { platform: 'unknown', version: '1.2\n', build: 401 } })).toBeUndefined();
    expect(readAppClient({ appClient: { version: '1..2', build: '.1' } })).toBeUndefined();

    const listWithProps = Object.assign([], { platform: 'ios', version: '1.2.3', build: '401' });
    expect(readAppClient({ appClient: listWithProps })).toBeUndefined();
  });

  it('never throws on throwing getters or revoked proxies', () => {
    const throwingBody = {};
    Object.defineProperty(throwingBody, 'appClient', {
      get() {
        throw new Error('boom');
      },
    });
    expect(readAppClient(throwingBody)).toBeUndefined();

    const partialThrowing = { version: '1.2.3', build: '407' };
    Object.defineProperty(partialThrowing, 'platform', {
      get() {
        throw new Error('platform boom');
      },
    });
    expect(readAppClient({ appClient: partialThrowing })).toEqual({ version: '1.2.3', build: '407' });

    const allThrowing = {};
    for (const key of ['platform', 'version', 'build']) {
      Object.defineProperty(allThrowing, key, {
        get() {
          throw new Error(`${key} boom`);
        },
      });
    }
    expect(readAppClient({ appClient: allThrowing })).toBeUndefined();

    const revoked = Proxy.revocable({}, {});
    revoked.revoke();
    expect(readAppClient(revoked.proxy)).toBeUndefined();
    expect(readAppClient({ appClient: revoked.proxy })).toBeUndefined();
  });
});
