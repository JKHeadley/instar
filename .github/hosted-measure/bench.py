#!/usr/bin/env python3
"""bench.py PLAN.json OUT MINUTES: the same test files in several arms, pass after pass, on one quiet hosted machine.
PLAN = {order: [arm...], arms: {arm: {dir, env, flags}}, lanes: [[name, config, {arm: [files]}]]}. The first pass of the order is
not counted. Computing time = user + system of the whole process tree as the kernel reports it (wait4)."""
import json, os, signal, subprocess, sys, time
plan, out, end = json.load(open(sys.argv[1])), sys.argv[2], time.monotonic() + float(sys.argv[3]) * 60
os.makedirs(out, exist_ok=True)
rounds, stopped, longest = [], None, 0
for i, arm in enumerate(plan['order']):
    if i and time.monotonic() + longest * 1.1 > end:
        stopped = f'{i} of {len(plan["order"])} passes done, the next would not fit'
        break
    a, got, t0 = plan['arms'][arm], {}, time.monotonic()
    for lane, config, files in plan['lanes']:
        tag, d = f'{i}-{arm}-{lane}', os.path.abspath(a['dir'])
        env = {**os.environ, 'INSTAR_TEST_WORKERS': '2' if lane == 'unit' else '1', **{k: v.replace('@PASS@', str(i)) for k, v in a.get('env', {}).items()}}
        t = time.monotonic()
        with open(f'{out}/{tag}.log', 'wb') as log:
            p = subprocess.Popen(['node', 'node_modules/vitest/vitest.mjs', 'run', '--config', config, '--reporter=json', f'--outputFile={os.path.abspath(out)}/{tag}.json',
                                  *a.get('flags', []), *files[arm]], cwd=d, env=env, stdin=subprocess.DEVNULL, stdout=log, stderr=log, start_new_session=True)
            while True:
                pid, st, use = os.wait4(p.pid, os.WNOHANG)
                if pid: break
                if time.monotonic() > end + 300:
                    os.killpg(p.pid, signal.SIGKILL)
                time.sleep(0.1)
        cases, ran = {}, 0
        try:
            for f in json.load(open(f'{out}/{tag}.json'))['testResults']:
                n = os.path.relpath(os.path.realpath(f['name']), os.path.realpath(d)); ran += 1
                if not f['assertionResults']: cases[n + ' > (whole file)'] = [f['status']]
                for c in f['assertionResults']: cases.setdefault(n + ' > ' + c['fullName'], []).append(c['status'])
        except OSError:
            stopped = f'{tag} wrote no result'
        got[lane] = {'cpu': round(use.ru_utime + use.ru_stime, 1), 'wall': round(time.monotonic() - t, 1), 'files': ran, 'cases': {k: sorted(v) for k, v in cases.items()}}
    longest = max(longest, time.monotonic() - t0)
    rounds.append({'pass': i, 'arm': arm, 'load': round(os.getloadavg()[0], 1), 'lanes': got})
    print(f'pass {i} {arm}' + ('' if i else ' (not counted)') + ': ' + ', '.join(
        f"{l} {g['files']} files {sum(map(len, g['cases'].values()))} cases {sum(v.count('failed') for v in g['cases'].values())} red, {g['cpu']} s computing, {g['wall']} s" for l, g in got.items()), flush=True)
    if stopped: break
json.dump(rounds, open(f'{out}/rounds.json', 'w'))
if stopped: print('STOPPED:', stopped)
for lane, _, _ in plan['lanes']:
    for key in ('cpu', 'wall'):
        print(lane, key, {x: [r['lanes'][lane][key] for r in rounds[1:] if r['arm'] == x] for x in plan['arms']})
    seen = {}
    for r in rounds:
        for c, v in r['lanes'][lane]['cases'].items(): seen.setdefault(c, {}).setdefault(r['arm'], set()).add(tuple(v))
    odd = [(c, {k: sorted(v) for k, v in s.items()}) for c, s in seen.items() if len(set().union(*s.values())) > 1]
    print(lane, 'cases whose result was not the same in every pass:', len(odd), *odd[:200], sep='\n   ')
