/**
 * A private IPv4 address for a test peer that does not depend on the machine's own network.
 *
 * The peer rules refuse loopback as a peer address, so these tests need a private one. They used the
 * machine's own address, and failed when a laptop changed networks in the middle of a run (45 cases,
 * 2026-12-20). Now every peer has one fixed private address, and a connection to it from this process
 * goes to this machine itself. Only the socket's target changes: the address rules, the resolver and
 * the request all see the private address. The server must listen on 127.0.0.1 or 0.0.0.0.
 *
 * Plain JavaScript, so a child process a test starts can load it too. Such a child must call it itself.
 */
import net from 'node:net';

export const PRIVATE_TEST_ADDRESS = '10.255.255.254';
const INSTALLED = Symbol.for('instar.test.privateAddressInstalled');

/** Route the address to this machine (first call only) and return it. The fetch guard in tests/vitest-setup.ts admits it from then on. */
export function privateTestAddress() {
  if (globalThis[INSTALLED] !== PRIVATE_TEST_ADDRESS) {
    const connect = net.Socket.prototype.connect;
    net.Socket.prototype.connect = function (...args) {
      // net.connect() passes one array of [options, callback]; a direct call passes the options themselves.
      const options = Array.isArray(args[0]) ? args[0][0] : args[0];
      if (options && typeof options === 'object' && options.host === PRIVATE_TEST_ADDRESS) options.host = '127.0.0.1';
      return connect.apply(this, args);
    };
    globalThis[INSTALLED] = PRIVATE_TEST_ADDRESS;
  }
  return PRIVATE_TEST_ADDRESS;
}
