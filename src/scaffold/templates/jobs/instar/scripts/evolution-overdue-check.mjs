#!/usr/bin/env node
// The server keeps the list even if the coordinator is offline.
function failed(reason) {
  console.log('JOB_RESULT failed Could not refresh the agent work list: ' + reason + '.');
  process.exitCode = 1;
}

const { INSTAR_AUTH_TOKEN: token, INSTAR_AGENT_ID: id, INSTAR_PORT: port } = process.env;
if (!token || !id || !/^\d{1,5}$/.test(port) || process.argv.length !== 2) {
  failed('missing job settings');
} else {
  const signal = AbortSignal.timeout(10000);
  let res;
  try {
    res = await fetch('http://127.0.0.1:' + port + '/evolution/actions/work-list', {
      method: 'POST', redirect: 'error', signal,
      headers: { Authorization: 'Bearer ' + token, 'X-Instar-AgentId': id },
    });
    if (!res.ok || !Number.isSafeInteger((await res.json()).count)) {
      failed('HTTP ' + res.status);
    } else {
      console.log('JOB_RESULT ok The agent work list is current.');
    }
  } catch {
    failed(signal.aborted ? 'no answer in 10 s' : res ? 'HTTP ' + res.status : 'connection failed');
  }
}
