// safe-fs-allow: test file — SafeFsExecutor removes only the per-test tmpdir.
/**
 * fix-classification §2: safe-merge's SECOND read, immediately before `gh pr merge`. The real script
 * runs as an installed copy against a fake `gh` that answers the PR body per read (the pairing read
 * first, the class check second, the second read third) and the label events per read.
 * Built from the round-2 second-pass reviewer's probe.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ACTIONS_FLOOR_CONTEXTS } from '../../scripts/safe-merge.mjs';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { writeStandInScript } from '../helpers/standInScript.js';

const SCRIPTS = path.resolve(__dirname, '../../scripts');
const HEAD = '0353e0c5932140fbe63133af7fd09bffe798a5da';
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'safe-merge-change-class-second-read.test.ts' }); });

function setup(bodies: string[], labelSeq: boolean[]) {
  const dir: string = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-second-read-'));
  const inst = path.join(dir, '.instar/shadow-install/node_modules/instar/scripts');
  fs.mkdirSync(inst, { recursive: true }); fs.cpSync(SCRIPTS, inst, { recursive: true });
  fs.writeFileSync(path.join(dir, '.instar/config.json'), JSON.stringify({ monitoring: { greenPrAutoMerge: { floor: 'actions' } } }));
  const checkRuns = ACTIONS_FLOOR_CONTEXTS.map((pin, i) => ({ name: pin.context, conclusion: 'success', app: { slug: pin.appSlug }, check_suite: { id: i + 10 } }));
  const workflowRuns = ACTIONS_FLOOR_CONTEXTS.map((pin, i) => ({ check_suite_id: i + 10, path: pin.workflowPath }));
  const checksRows = ACTIONS_FLOOR_CONTEXTS.map((pin) => ({ name: pin.context, bucket: 'pass' }));
  const state = { dir, bodies, labelSeq, checkRuns, workflowRuns, checksRows, HEAD };
  fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify(state));
  writeStandInScript(path.join(dir, 'gh'), `#!/bin/sh\nexec node '${dir}/gh.cjs' "$@"\n`);
  fs.writeFileSync(path.join(dir, 'gh.cjs'), `const fs=require('fs');const st=JSON.parse(fs.readFileSync(${JSON.stringify(path.join(dir,'state.json'))},'utf8'));
const a=process.argv.slice(2);const j=a.join(' ');fs.appendFileSync(st.dir+'/calls.log',j+'\\n');
const cnt=(k)=>{const f=st.dir+'/cnt-'+k;const n=fs.existsSync(f)?+fs.readFileSync(f,'utf8'):0;fs.writeFileSync(f,String(n+1));return n;};
const out=(v)=>{process.stdout.write(typeof v==='string'?v:JSON.stringify(v));process.exit(0);};
const view={state:'OPEN',mergedAt:null,headRefOid:st.HEAD,baseRefName:'main',reviewDecision:'',isDraft:false,author:{login:'EchoOfDawn'},isCrossRepository:false};
if(j.startsWith('pr view')) out(fs.existsSync(st.dir+'/merged')?{...view,state:'MERGED',mergedAt:'x'}:view);
if(j.startsWith('pr checks')) out(st.checksRows);
if(j.startsWith('pr merge')){fs.writeFileSync(st.dir+'/merged','');out('merged');}
if(j.startsWith('api graphql')){const n=cnt('labels');const hit=st.labelSeq[Math.min(n,st.labelSeq.length-1)];out({data:{repository:{pullRequest:{timelineItems:{pageInfo:{hasNextPage:false},nodes:hit?[{createdAt:'2026-11-28T00:00:00Z',label:{name:'class-challenged'}}]:[]}}}}});}
if(a[0]==='api'&&a[1]==='user') out({login:'EchoOfDawn'});
if(j.includes('--paginate')&&/\\/files/.test(j)) out([[{filename:'scripts/x.mjs'}]]);
const p=a[1]||'';
if(/pulls\\/2302\\/files/.test(p)) out([{filename:'scripts/x.mjs'}]);
if(/pulls\\/2302\\/commits/.test(p)) out([]);
if(/pulls\\?state=open&base=/.test(p)) out([[]]);
if(/pulls\\/2302$/.test(p)){const n=cnt('pr');out({state:'open',head:{sha:st.HEAD,ref:'feature',repo:{full_name:'JKHeadley/instar'}},base:{ref:'main',repo:{full_name:'JKHeadley/instar'}},body:st.bodies[Math.min(n,st.bodies.length-1)],user:{login:'EchoOfDawn'},labels:[],created_at:'2026-12-01T00:00:00Z'});}
if(/commits\\/main$/.test(p)) out({sha:'b'.repeat(40)});
if(/contents\\/package.json/.test(p)) out({content:Buffer.from(JSON.stringify({files:['scripts']})).toString('base64'),encoding:'base64'});
if(/STANDARDS-REGISTRY/.test(p)) out('# registry\\n');
if(/feature-ladders/.test(p)) out({entries:[]});
if(/check-runs/.test(p)) out([{check_runs:st.checkRuns}]);
if(/actions\\/runs/.test(p)) out([{workflow_runs:st.workflowRuns}]);
if(/rules\\/branches/.test(p)) out([{type:'required_status_checks',parameters:{required_status_checks:[{context:'instar/local-verify'}]}}]);
if(/\\/status/.test(p)) out({statuses:[{context:'instar/local-verify',state:'success'}]});
out('{}');
`);
  dirs.push(dir);
  return { dir, script: path.join(inst, 'safe-merge.mjs') };
}

function run(bodies: string[], labelSeq: boolean[] = [false]) {
  const { dir, script } = setup(bodies, labelSeq);
  const r = spawnSync(process.execPath, [script, '2302', '--auto', '--squash', '--repo', 'JKHeadley/instar'], { encoding: 'utf-8', env: { ...process.env, INSTAR_MERGE_FLOOR: 'actions', PATH: `${dir}:${process.env.PATH}` } });
  // The fake gh's merge output has no trailing newline, so the result marker can share its line.
  const m = [...r.stdout.matchAll(/safe-merge-result: (\{.*\})/g)].pop();
  const line = m ? m[1] : '';
  const calls = fs.readFileSync(path.join(dir, 'calls.log'), 'utf8');
  return { status: r.status, result: line ? JSON.parse(line) : null, merged: calls.includes('pr merge'), mergeCall: calls.split('\n').find((c) => c.startsWith('pr merge')) ?? '', stderr: r.stderr };
}

const L1 = 'Change class: capability — ladder: not applicable: a probe';
const L2 = 'Change class: capability — ladder: not applicable: an edited probe';

describe('safe-merge: the change-class second read before the merge (fix-classification §2)', () => {
  it('an unchanged line merges, with the decision record from the second read', () => {
    const r = run([L1]);
    expect(r.status).toBe(0);
    expect(r.result?.result).toBe('merged');
    expect(r.merged).toBe(true);
    expect(r.mergeCall).toContain('Change-Class: capability — ladder: not applicable: a probe');
  }, 60_000);
  it('a class line edited during the wait is refused at the second read and never merges', () => {
    const r = run([L1, L1, L2]);
    expect(r.result).toMatchObject({ result: 'refused:change-class-policy', read: 'second' });
    expect(r.merged).toBe(false);
  }, 60_000);
  it('a class line removed during the wait is refused at the second read', () => {
    const r = run([L1, L1, 'no line']);
    expect(r.result).toMatchObject({ result: 'refused:change-class-policy', read: 'second' });
    expect(r.merged).toBe(false);
  }, 60_000);
  it('a class-challenged label applied during the wait is refused at the second read', () => {
    const r = run([L1], [false, true]);
    expect(r.result).toMatchObject({ result: 'refused:change-class-policy', read: 'second' });
    expect(r.merged).toBe(false);
  }, 60_000);
  // Round-3 review note: this is refused at the FIRST read (a shipped file and no line), so it does not
  // exercise a line appearing during the wait; it pins that no merge follows a first-read refusal.
  it('a shipped change with no line at the first read never merges, whatever the body says later', () => {
    const r = run(['x', 'x', L1]);
    expect(r.merged).toBe(false);
  }, 60_000);
});
