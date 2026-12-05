# Side-effects review for Chief of Staff and health reads

**Change class:** `Change class: correction — corrects: observed: the main thread was in synchronous file reads during repeated health failures, and Chief of Staff and job-state requests synchronously read files — surface: server responsiveness during ordinary dashboard polling and health checks`

## Decision points and scope

The worker supplies dashboard presentation. It runs the existing journal readers without opening a writer or flushing the production journal. Requests share one worker. A complete read with matching stamps before and after the read can be reused. A changed or unreadable Chief of Staff stream leaves coverage unavailable. An unknown file set or input above the 64 MiB combined journal budget returns a temporary-unavailable response. Overlapping readers of the same mode share the dashboard fold, and the worker deadline does not release its slot before the worker exits. The existing project authority, phone placement, journal format and replication rules stay in effect.

The health route reads the latest completed scheduled-job snapshot and continues to use the existing failure threshold and age window. The initial job calculation can be unavailable during startup without making the listener unready. An unreadable job file retains its own last known result when available. Other readable job rows still update. A native read occupies one of four slots until it settles. The sampler gives each row one second, then can continue to later jobs if a slot remains. The next refresh begins at the first job skipped for capacity. Authenticated callers can see partial coverage, the newest measurement, the oldest retained row and sample age. The scheduler is still the writer.

## Diagnostics and rollback

The existing private 128-entry ring records fixed route names, elapsed timing and response outcomes. The only origin labels are for server-generated Needs You reads made over loopback. The body, user agent, source address, credentials and correlation marker are omitted. No authorization uses the diagnostic origin. The prior code can resume using the same durable files after a rollback.

## Verification

Two native samples at 09:31 and 09:32 Pacific showed synchronous UTF-8 file reads during an HTTP stall. The samples did not identify the JavaScript caller. Signed source inspection showed complete journal reads in the Chief of Staff handler and repeated job-state reads in both health views.

Focused Mini testing passed 16 unit tests and 18 integration tests. Three Needs You lifecycle tests passed on tree `cf34c8018ef65c544541498789a338b528317c51`. The Chief of Staff lifecycle suite then passed four tests on `f7725fc0a41f31d79714813d48f595b8c270c19e` after a fixture-only newline repair. The runtime and the other test files are byte-identical across those trees. The Mini receipts are ST-1027 and ST-1029. The R7 health-only delta passed all eight health integration tests on tree `e096797c708c5b0f090f314af7e6eff3f814d14d` in ST-1040. Its new saturated-read fixture demonstrated that the previously skipped job was sampled first on the next refresh. Protected canonical verification and live observation remain pending.

One disposable Mini round used 6,115 own and 1,900,719 peer journal bytes beside an unrelated sparse stream. Its two concurrent dashboard requests took 97.078 and 96.895 ms cold, then 54.670 and 54.457 ms warm. Basic and authenticated health took 8.600 and 8.624 ms cold, then 1.918 and 1.909 ms warm. The fixture uses the compiled worker and does not measure a signed production comparison.

## Second-pass review

**Reviewer:** Echo (Increasing Throughput)

The reviewer reproduced the exact source and test trees, checked the same-read coverage and the held worker slot, and concurred on the R6 source and focused receipts, then independently verified the R7 capacity-ordering delta. The review prompted per-job failure isolation, a request-bound mode wait, a single fold for concurrent requests, and measurement of whole HTTP replies.

## Class-closure declaration

`unbounded-self-action` is not applicable. A received HTTP request is the only source of work. Journal workers and job-state samples have bounded outstanding slots. A timer ends a wait or asks the worker to stop. It never starts a fresh worker or retries on its own.
