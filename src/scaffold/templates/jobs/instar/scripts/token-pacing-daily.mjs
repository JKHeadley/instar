#!/usr/bin/env node
import { appendFile, mkdir } from 'node:fs/promises';

const hour = 3600000;
const folder = '.instar/state/token-pacing';
const history = folder + '/daily.jsonl';
const goal = 'Use every account as fully as it allows before its week ends, at least 95 percent, without all accounts being empty at once.';

async function request(path, body, optionalStatus) {
  const { INSTAR_PORT: port, INSTAR_AGENT_ID: id, INSTAR_AUTH_TOKEN: token } = process.env;
  if (process.argv.length !== 2 || !id || !token || !/^\d{1,5}$/.test(port)) throw new Error('Missing job settings');
  const result = await fetch('http://127.0.0.1:' + port + path, {
    method: body ? 'POST' : 'GET', body: JSON.stringify(body),
    headers: { Authorization: 'Bearer ' + token, 'X-Instar-AgentId': id, 'Content-Type': 'application/json' },
    redirect: 'error', signal: AbortSignal.timeout(10000),
  });
  if (result.status === optionalStatus) return null;
  if (!result.ok) throw new Error('Daily review unavailable');
  return result.json();
}

function creditsFor(provider, account, snapshot, now) {
  if (provider === 'anthropic') return 'not read';
  // The forecast can come from a peer. Only join credits from the same fresh reading.
  const credits = snapshot?.resetCredits;
  if (!account.fresh || account.disagree || !account.newestMeasuredAt || snapshot?.measuredAtSynthesized ||
      Date.parse(snapshot?.measuredAt) !== Date.parse(account.newestMeasuredAt) ||
      !Number.isInteger(credits?.available) || !Array.isArray(credits.expiresAt) ||
      credits.available !== credits.expiresAt.length ||
      !credits.expiresAt.every(date => Date.parse(date) > now)) return 'unknown';
  return { available: credits.available, expiresAt: credits.expiresAt };
}

async function review() {
  const forecast = await request('/quota-pacing', undefined, 503);
  if (forecast === null || forecast.providers.flatMap(p => p.accounts).length < 2) return 'skipped';
  const pool = await request('/subscription-pool');
  if (!await request('/initiatives/token-pacing', undefined, 404)) {
    await request('/initiatives', {
      id: 'token-pacing', title: 'Token Pacing', description: goal,
      phases: [{ id: 'daily', name: 'Review weekly usage', status: 'in-progress',
        summary: 'Read the latest row and notice in ' + history + ' each morning.' }],
    });
  }
  const now = Date.now();
  const accounts = [];
  const notices = [];
  let next;
  for (const { provider, accounts: group, verdict, plain } of forecast.providers) {
    if (verdict === 'runs-dry') notices.push(plain);
    for (const account of group) {
      const { accountId, weekly } = account;
      const local = pool.accounts.find(a => a.id === accountId && a.provider === provider);
      const fresh = account.fresh && !account.disagree && Date.parse(weekly?.resetsAt) > now;
      const read = key => fresh && Number.isFinite(weekly[key]) && weekly[key] >= 0 ? weekly[key] : 'unknown';
      const free = creditsFor(provider, account, local?.lastQuota, now);
      const row = { provider, accountId, used: read('used'), low: read('low'), central: read('central'),
        high: read('high'), resetsAt: fresh ? weekly.resetsAt : 'unknown', resetCredits: free };
      accounts.push(row);
      // A stale account can still be the one whose week ends first. Its unknown row then keeps a later one quiet.
      const endsAt = Date.parse(weekly?.resetsAt);
      if (endsAt > now && (!next || endsAt < next.endsAt)) next = { ...row, endsAt };
      if (local?.statusCause !== 'codex-device-limit' &&
          (account.staleReason === 'signed-out' || account.status === 'needs-reauth' || local?.status === 'needs-reauth')) {
        notices.push(accountId + ' needs a sign-in.');
      }
      for (const date of free.expiresAt ?? []) {
        if (Date.parse(date) <= now + 7 * 24 * hour) {
          notices.push(accountId + ' has a free reset ending ' + date.slice(0, 10) +
            '. Use it only in its last hours and when the account is nearly full.');
        }
      }
    }
  }
  if (next && [next.used, next.low, next.central, next.high].every(Number.isFinite) &&
      next.used <= next.high && next.high < 95 && next.endsAt <= now + 48 * hour) {
    const hours = Math.ceil((next.endsAt - now) / hour);
    notices.push(next.accountId + ' may leave ' + Number((100 - next.high).toFixed(2)) +
      ' percentage points unused with ' + hours + ' hours left.');
  }
  const notice = notices.join(' ').replace(/[\r\n]+/g, ' ');
  await mkdir(folder, { recursive: true });
  await appendFile(history, JSON.stringify({ day: new Date(now).toISOString().slice(0, 10), accounts, notice }) + '\n', { mode: 0o600 });
  return notice ? 'ok ' + notice : 'ok';
}

// Even a quiet script must return one scheduler status or the run counts as failed.
try {
  console.log('JOB_RESULT ' + await review());
} catch {
  console.log('JOB_RESULT failed Could not record the daily allowance review.');
  process.exitCode = 1;
}
