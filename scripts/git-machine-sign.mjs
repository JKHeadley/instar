#!/usr/bin/env node
// Git's gpg.ssh.program contract. OpenSSH handles verification. For signing,
// Node accepts the machine's existing PKCS#8 key directly. Encode only the
// public key and signature in the OpenSSH PROTOCOL.sshsig wire format.
import { createHash, createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
if (args[0] !== '-Y' || args[1] !== 'sign') {
  const result = spawnSync('ssh-keygen', args, { stdio: 'inherit' });
  process.exit(result.status ?? 1);
}

function field(value) {
  const bytes = Buffer.from(value);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(bytes.length);
  return Buffer.concat([size, bytes]);
}

try {
  const keyPath = args[args.indexOf('-f') + 1];
  const file = args.at(-1);
  if (!args.includes('-f') || args[args.indexOf('-n') + 1] !== 'git' || !file) throw new Error();
  const key = createPrivateKey(readFileSync(keyPath));
  if (key.asymmetricKeyType !== 'ed25519') throw new Error();
  const raw = Buffer.from(createPublicKey(key).export({ format: 'jwk' }).x, 'base64url');
  const algorithm = field('ssh-ed25519');
  const magic = Buffer.from('SSHSIG');
  const context = Buffer.concat([field('git'), field(''), field('sha512')]);
  const digest = createHash('sha512').update(readFileSync(file)).digest();
  const signature = sign(null, Buffer.concat([magic, context, field(digest)]), key);
  const body = Buffer.concat([
    magic, Buffer.from([0, 0, 0, 1]), field(Buffer.concat([algorithm, field(raw)])),
    context, field(Buffer.concat([algorithm, field(signature)])),
  ]).toString('base64').match(/.{1,70}/g).join('\n');
  writeFileSync(file + '.sig', '-----BEGIN SSH SIGNATURE-----\n' + body + '\n-----END SSH SIGNATURE-----\n',
    { flag: 'wx', mode: 0o600 });
} catch {
  console.error('Could not sign the Git change with the machine key.');
  process.exitCode = 1;
}
