"""Run the stopgap's Momentum decision (project-wall-idle-check.py) on a scripted server, for the replay (§10).

Input (stdin, JSON): {"script": path, "enrolled": {...}|null, "coverage": {...}|null, "post": [status, body],
"cacheKeys": [...], "pending": [...], "topic": 5, "since": seconds,
"session": {...}, "ownership": [status, body], "enrolledAgain": what the second list read answers (default: the same),
"wakeIntake": [status, body] allows a request to the stopgap-wake intake and answers it,
"legacyDecision": {"screen": text, "idleMin": minutes, "now": seconds, when the screen was read}}
Output (stdout, JSON): {"outcome", "sent": [suffixes], "posts": [bodies], "wakes": [stopgap-wake bodies], "pending": [rows], "stale": [...]}
"""
import importlib.util, json, os, sys, tempfile, urllib.parse

cfg = json.load(sys.stdin)
spec = importlib.util.spec_from_file_location("stopgap", cfg["script"])
m = importlib.util.module_from_spec(spec)
sys.dont_write_bytecode = True
spec.loader.exec_module(m)
tmp = tempfile.TemporaryDirectory()
d = tmp.name
m.MOMENTUM_CACHE = d + "/cache.json"
m.MOMENTUM_PENDING = d + "/pending.jsonl"
if cfg.get("cacheKeys") is not None:
    json.dump({"enabled": True, "keys": cfg["cacheKeys"]}, open(m.MOMENTUM_CACHE, "w"))
for row in cfg.get("pending") or []:
    open(m.MOMENTUM_PENDING, "a").write(json.dumps(row) + "\n")
posts = []
wakes = []
list_reads = []
topic = cfg.get("topic", 5)

def call(method, path, body=None):
    parsed = urllib.parse.urlsplit(path)
    if method == "GET" and parsed.path == "/pool/ownership-view":
        if urllib.parse.parse_qs(parsed.query).get("key") != [str(topic)]:
            raise AssertionError(f"ownership requested for the wrong topic: {path}")
        return tuple(cfg.get("ownership", [404, None]))
    if path.endswith("/enrolled"):
        list_reads.append(path)
        listing = cfg["enrolledAgain"] if len(list_reads) > 1 and "enrolledAgain" in cfg else cfg.get("enrolled")
        return (200, listing) if listing is not None else (0, None)
    if path.endswith("/coverage"):
        return (200, cfg["coverage"]) if cfg.get("coverage") is not None else (0, None)
    if method == "POST" and path == f"/work/projects/telegram:{topic}/momentum/stopgap-wake" and cfg.get("wakeIntake"):
        wakes.append(body)
        return tuple(cfg["wakeIntake"])
    if method != "POST" or not path.endswith("/wake-request"):
        raise AssertionError(f"unexpected stopgap request: {method} {path}")
    posts.append(body)
    st, b = cfg.get("post") or [0, None]
    return st, b

if cfg.get("legacyDecision"):
    # The script's own idle rule on a recorded screen (main(): not busy, idle for IDLE_MIN, no stated checkpoint).
    # The fixture says when its screen was read. A stated time ("11:59 pm") means another thing at another hour or in
    # another time zone, so neither the clock nor the zone of the computer that runs this may decide.
    import time as _t
    os.environ["TZ"] = "America/Los_Angeles"; _t.tzset()
    screen = cfg["legacyDecision"]["screen"]; idle = cfg["legacyDecision"]["idleMin"]
    now = cfg["legacyDecision"]["now"]
    tail = "\n".join(screen.strip().splitlines()[-25:])
    idle_kind = (not m.BUSY.search(tail)) and idle >= m.IDLE_MIN
    cp = m.stated_checkpoint(screen, now)
    print(json.dumps({"wake": bool(idle_kind and not cp), "idleRule": bool(idle_kind), "statedCheckpoint": bool(cp), "idleMinConstant": m.IDLE_MIN}))
    sys.exit(0)

m._momentum_call = call
m._MOMENTUM.clear(); m._MOMENTUM.update(loaded=False, enabled=False, keys=[], coverage=None, confirmed=False)
out = {}
if cfg.get("flushOnly"):
    m.momentum_flush_pending()
    out["outcome"] = "flushed"
else:
    sent = []
    m.wake_text = lambda _topic: "made-up next step"  # never the installed plan of a real project
    out["outcome"] = m.momentum_dispatch(topic, cfg.get("since", 1_800_000_000), sent.append, cfg["session"])
    out["sent"] = sent
out["posts"] = posts
out["wakes"] = wakes
out["pending"] = [json.loads(l) for l in open(m.MOMENTUM_PENDING)] if os.path.exists(m.MOMENTUM_PENDING) else []
out["stale"] = m._MOMENTUM.get("stale") or []
print(json.dumps(out))
