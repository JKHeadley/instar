import subprocess,os,time,sys
env={k:v for k,v in os.environ.items() if k not in('TMUX','TMUX_PANE')}
n=int(sys.argv[1]); w=sys.argv[2]; bad=0; waits=0; ex=[]
def run(i):
    global bad,waits
    S=f"/tmp/dj{w}{i}.sock"
    t=lambda *a: subprocess.run(['tmux','-f','/dev/null','-S',S,*a],capture_output=True,text=True,env=env)
    try:
        t('start-server',';','set-option','-gw','remain-on-exit','failed',';','new-session','-d','-s','x','echo "exceeded retry limit, last status: 429 Too Many Requests"; exit 1')
        for k in range(200):
            o=t('display-message','-t','=x:','-p','#{pane_dead}||#{pane_dead_status}||#{pane_dead_signal}').stdout.strip().split('||')
            if o[0]=='1' and (o[1] or o[2]): break
            time.sleep(0.002)
        c=t('capture-pane','-t','=x:','-p','-S','-60')
        if '429 Too Many Requests' not in c.stdout:
            bad+=1; ex.append((c.returncode,c.stdout.strip()[:120],c.stderr.strip()[:100],k,o))
            time.sleep(0.3); c=t('capture-pane','-t','=x:','-p','-S','-60'); ex.append(('later','429' in c.stdout))
    finally:
        t('kill-server')
        if os.path.exists(S): os.unlink(S)
t0=time.time()
for i in range(n):
    if time.time()-t0>40: break
    run(i)
print(w,'rounds',i+1,'text missing',bad,ex[:6],round(time.time()-t0,1),'s')
