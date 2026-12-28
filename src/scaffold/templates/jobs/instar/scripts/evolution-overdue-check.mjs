#!/usr/bin/env node
// Report only. Never change an action or send a message.
async function request(route, body, method = body ? 'POST' : 'GET') {
  const { INSTAR_AUTH_TOKEN: token, INSTAR_AGENT_ID: id, INSTAR_PORT: port } = process.env;
  if (!token || !id || !/^\d{1,5}$/.test(port) || process.argv.length !== 2) throw new Error('Missing job settings');
  const res = await fetch('http://127.0.0.1:' + port + route, {
    method, redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { Authorization: 'Bearer ' + token, 'X-Instar-AgentId': id, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (route === '/attention/clear' && res.status === 503 && (await res.json()).error === 'Telegram not configured') {
    // Local attention has no condition-clear endpoint. Only resolve our own open item.
    const row = await request('/attention/evolution-overdue');
    if (row?.surface === 'local' && row.sourceContext === 'evolution-overdue-check' && row.status === 'OPEN') {
      await request('/attention/evolution-overdue', { status: 'done', resolution: body.resolution }, 'PATCH');
    }
    return;
  }
  if (route === '/attention/evolution-overdue' && method === 'GET' && res.status === 404) return null;
  if (!res.ok) throw new Error('Action service unavailable');
  return body ? undefined : res.json();
}

try {
  const { overdue } = await request('/evolution/actions/overdue');
  if (!Array.isArray(overdue)) throw new Error('Missing overdue list');
  const conditionKey = 'evolution-overdue';
  if (!overdue.length) {
    await request('/attention/clear', { conditionKey, resolution: 'no evolution actions are overdue' });
    console.log('JOB_RESULT ok No overdue actions.');
  } else {
    const { actions } = await request('/evolution/actions?status=pending');
    const cutoff = Date.now() - 48 * 3600000;
    const stale = actions.filter(a => !a.dueBy && Date.parse(a.createdAt) < cutoff).length;
    const body = overdue.length + ' overdue, ' + stale + ' pending over 48h';
    await request('/attention', { id: conditionKey, conditionKey, title: 'Evolution actions are overdue',
      body, priority: 'medium', source: 'evolution-overdue-check' });
    console.log('JOB_RESULT ok ' + body);
  }
} catch {
  console.log('JOB_RESULT failed Could not refresh the overdue action count.');
  process.exitCode = 1;
}
