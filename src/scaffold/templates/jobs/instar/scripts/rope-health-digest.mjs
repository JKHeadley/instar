#!/usr/bin/env node
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { isIP } from 'node:net';

function safe(line) {
  return typeof line === 'string' && line.trim() && line.length <= 950 && !/[\r\n@]|:\/\/|www\.|\b[\w-]+\.[a-z]{2,}\b|\b(?:\d{1,3}\.){3}\d{1,3}\b/i.test(line)
    && !line.split(/[\s()[\],]+/).some(word => isIP(word.replace(/[.!?]$/, '')))
    && line.trim().split(/[.!?]+\s+/).length <= 3;
}

async function main() {
  const { INSTAR_AUTH_TOKEN: token, INSTAR_AGENT_ID: id, INSTAR_PORT: port } = process.env;
  if (!token || !id || !/^\d{1,5}$/.test(port) || process.argv.length !== 2) throw new Error('Missing job settings');
  const res = await fetch('http://127.0.0.1:' + port + '/mesh/rope-health?digest=1', {
    headers: { Authorization: 'Bearer ' + token, 'X-Instar-AgentId': id },
    signal: AbortSignal.timeout(10000), redirect: 'error',
  });
  if (res.status === 503) return 'skipped Monitoring is off.';
  if (!res.ok) throw new Error('Monitor unavailable');
  let { digest, peers } = await res.json();
  if (digest === null) return 'ok No connection issues.';
  // Only whole names from this same answer. Never turn an IP address or URL into a permitted nickname.
  const names = new Set(Array.isArray(peers) ? peers.map(p => p?.nickname) : []);
  if (typeof digest === 'string') {
    digest = digest.replace(/(?<!\S)[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)+(?=\s|[,.!?;:]?(?:\s|$))/gu,
      word => names.has(word) && !isIP(word) && !/^\d+(?:\.\d+){3}$/.test(word) ? word.replaceAll('.', ' ') : word);
  }
  if (!safe(digest)) throw new Error('Unsafe digest');
  const topic = JSON.parse(fs.readFileSync('.instar/config.json', 'utf8')).monitoring?.ropeHealth?.digestTopicId;
  if (topic == null || topic === '') return 'ok ' + digest;
  if (!Number.isSafeInteger(topic) || topic <= 0) throw new Error('Invalid destination');
  const result = spawnSync('bash', ['.instar/scripts/telegram-reply.sh', String(topic)], {
    input: digest, stdio: ['pipe', 'ignore', 'ignore'], timeout: 45000,
  });
  // 2: nobody knows whether it arrived. A failed run is repeated, and that would send it twice.
  if (result.status === 2) return 'ok The daily connection report may not have arrived. It is not sent again.';
  if (result.status !== 0) throw new Error('Delivery failed');
  return 'ok Sent the daily connection report.';
}

try {
  console.log('JOB_RESULT ' + await main());
} catch {
  console.log('JOB_RESULT failed Could not verify or deliver the daily connection report.');
  process.exitCode = 1;
}
