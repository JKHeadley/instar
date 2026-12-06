"""Run the stopgap's Momentum decision (project-wall-idle-check.py) on a scripted server, for the replay (§10).

Input (stdin, JSON): {"script": path, "enrolled": {...}|null, "coverage": {...}|null, "post": [status, body],
"cacheKeys": [...], "pending": [...], "topic": 5, "since": seconds}
Output (stdout, JSON): {"outcome", "sent": [suffixes], "posts": [bodies], "pending": [rows], "stale": [...]}
"""
import importlib.util, json, os, sys, tempfile

cfg = json.load(sys.stdin)
spec = importlib.util.spec_from_file_location("stopgap", cfg["script"])
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
d = tempfile.mkdtemp()
m.MOMENTUM_CACHE = d + "/cache.json"
m.MOMENTUM_PENDING = d + "/pending.jsonl"
if cfg.get("cacheKeys") is not None:
    json.dump({"enabled": True, "keys": cfg["cacheKeys"]}, open(m.MOMENTUM_CACHE, "w"))
for row in cfg.get("pending") or []:
    open(m.MOMENTUM_PENDING, "a").write(json.dumps(row) + "\n")
posts = []
topic = cfg.get("topic", 5)
session = {"remote": False, "machineId": "replay-owner"}

def call(method, path, body=None):
    if path.startswith("/pool/ownership-view?"):
        return (200, {"key": str(topic), "status": "active", "owner": session["machineId"]})
    if path.endswith("/enrolled"):
        return (200, cfg["enrolled"]) if cfg.get("enrolled") is not None else (0, None)
    if path.endswith("/coverage"):
        return (200, cfg["coverage"]) if cfg.get("coverage") is not None else (0, None)
    posts.append(body)
    st, b = cfg.get("post") or [0, None]
    return st, b

if cfg.get("legacyDecision"):
    # The script's own idle rule on a recorded screen (main(): not busy, idle for IDLE_MIN, no stated checkpoint).
    import time as _t
    screen = cfg["legacyDecision"]["screen"]; idle = cfg["legacyDecision"]["idleMin"]
    now = _t.time()
    tail = "\n".join(screen.strip().splitlines()[-25:])
    idle_kind = (not m.BUSY.search(tail)) and idle >= m.IDLE_MIN
    cp = m.stated_checkpoint(screen, now)
    print(json.dumps({"wake": bool(idle_kind and not cp), "idleRule": bool(idle_kind), "statedCheckpoint": bool(cp), "idleMinConstant": m.IDLE_MIN}))
    sys.exit(0)

m._momentum_call = call
m._MOMENTUM.clear(); m._MOMENTUM.update(loaded=False, enabled=False, keys=[], coverage=None)
out = {}
if cfg.get("flushOnly"):
    m.momentum_flush_pending()
    out["outcome"] = "flushed"
else:
    sent = []
    out["outcome"] = m.momentum_dispatch(topic, cfg.get("since", 1_800_000_000), sent.append, session)
    out["sent"] = sent
out["posts"] = posts
out["pending"] = [json.loads(l) for l in open(m.MOMENTUM_PENDING)] if os.path.exists(m.MOMENTUM_PENDING) else []
out["stale"] = m._MOMENTUM.get("stale") or []
print(json.dumps(out))
