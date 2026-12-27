"""deadpane-text2.py N LABEL MODE [TMUX] : is the last line of a job still in its dead tmux window?
[TMUX] = path of the tmux program, default the one in PATH.
MODE plain: print, then exit (as the test does today). pause: 0.2 s between line and end.
     held: the job ends only after the line was SEEN in the window (a release file). At most 40 s."""
import subprocess,os,time,sys
mode=sys.argv[3]; TM=sys.argv[4] if len(sys.argv)>4 else 'tmux'
env={k:v for k,v in os.environ.items() if k not in('TMUX','TMUX_PANE')}
n=int(sys.argv[1]); w=sys.argv[2]; bad=0; waits=0; ex=[]
def run(i):
    global bad,waits
    S=f"/tmp/dj{w}{mode[1]}{i}.sock"; rel=S+".go"
    t=lambda *a: subprocess.run([TM,'-f','/dev/null','-S',S,*a],capture_output=True,text=True,env=env)
    try:
        t('start-server',';','set-option','-gw','remain-on-exit','failed',*([';','set-hook','-g','after-new-session','pipe-pane "cat >/dev/null"'] if mode=='piped' else []),';','new-session','-d','-s','x','echo "exceeded retry limit, last status: 429 Too Many Requests"; '+{'plain':'','piped':'','pause':'sleep 0.2; ','held':f'while [ ! -f {rel} ]; do sleep 0.02; done; '}[mode]+'exit 1')
        if mode=='held':
            for k in range(500):
                if '429 Too Many' in t('capture-pane','-t','=x:','-p','-S','-60').stdout: break
                time.sleep(0.01)
            else: ex.append('line never seen while the job was alive')
            open(rel,'w').close()
        for k in range(1000):
            o=t('display-message','-t','=x:','-p','#{pane_dead}||#{pane_dead_status}||#{pane_dead_signal}').stdout.strip().split('||')
            if o[0]=='1' and (o[1] or o[2]): break
            time.sleep(0.002)
        c=t('capture-pane','-t','=x:','-p','-S','-60')
        if '429 Too Many Requests' not in c.stdout:
            bad+=1; ex.append((c.returncode,c.stdout.strip()[:120],c.stderr.strip()[:100],k,o))
            time.sleep(0.3); c=t('capture-pane','-t','=x:','-p','-S','-60'); ex.append(('later','429' in c.stdout))
    finally:
        t('kill-server')
        for q in (S,rel):
            if os.path.exists(q): os.unlink(q)
t0=time.time()
for i in range(n):
    if time.time()-t0>40: break
    run(i)
print(w,mode,subprocess.run([TM,'-V'],capture_output=True,text=True).stdout.strip(),'load',round(os.getloadavg()[0]),'rounds',i+1,'text missing',bad,ex[:6],round(time.time()-t0,1),'s')
