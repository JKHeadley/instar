# Side-Effects Review — The test of a repeated signed reply no longer depends on speed

**Version / slug:** `group-repeat-of-a-signed-reply-meets-the-first-delivery`

**Change class:** no-behaviour-change — tests only

## Three questions

1. **Harm removed, and how often:** on 30 December 2026 a whole test run was green only because this case got a second try. It sent a reply twice and counted one delivery, but that holds only while the first delivery is still running. After such a run the next restart has to check the main version again in full, which takes more than half an hour.
2. **Smallest change:** one test file: the first delivery is held open until the repeat has its answer, and the late repeat gets a case of its own.
3. **Left out on purpose:** the product. A repeat that comes after the first delivery has ended is handed on again, marked as a resent copy. That rule is older than this test and is written in src/threadline/InboundIdLedger.ts, in the function that classifies a known message number.

## What is known and what is inferred

- The test holds the first delivery at the point where it reaches the topic. It does not show what happens to a repeat that arrives earlier than that.
- If the first case fails before that point, the answer it had prepared stays in line and can make the next cases fail too. The first failure of this file is the one to read.

## What changes

- **During the first delivery:** the case waits until the reply has reached the topic, holds it there, sends the repeat and expects a refusal that says the first one is still at work. Then it releases the first delivery and counts exactly one.
- **After the first delivery:** a new case sends the same reply again until it is taken. It expects exactly two deliveries on the same thread: the first with the plain text, the second with the line that marks a resent copy.
- **Both run in both modes** of the signature check, enforced and watched.

## 1. Over-block

None.

## 2. Under-block

None known beyond the limits above. No case is gone and no comparison is weaker: the old one took either of two answers for the repeat, the new one takes one.

## 3. Level-of-abstraction fit

In the test file. The rule about repeats stays where it is, in the record of incoming messages.

## 4. Signal vs authority compliance

No permission is touched.

## 4b. Judgment-point check

None.

## 5. Interactions

None.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

No visible change.

## Self-action
unbounded-self-action: none. No restart, repeat, notice or message is added to the product.

## Simplest robust route
simplestRobustRoute: The change rests on the standard Zero-Failure: a test that fails without a fault in the product is repaired, not repeated. Required outcome: the test gives the same result however fast the first delivery is. Failure prevented: a green run that needed a second try, and the extra full check behind it. Guard: the order of events is set by the test itself and not by the clock. The limit of 15 seconds on each wait is the one this file already uses, and it only ends a case that hangs.

## 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code.

## Team posture
Who may see: unchanged. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** earlier repairs of this file and of tests that depend on which of two events comes first
- **Nearest record:** the landed change of 30 December 2026 that brought this case in
- **Found:** the rule that lets a late repeat in again is older than the case and is written down with its reason
- **Differs:** here nothing waits longer. The test decides the order itself.

## Constitution check

One run on 31 December 2026: 113 standards checked, three remarks. One changed these papers, two are kept with a reason.

- **Verify the State, Not Its Symbol:** kept. The late case takes the accepted repeat as the sign that the first delivery has ended. The other case holds the first delivery open and demands a refusal in just that state, so a repeat that is accepted too early turns that case red.
- **Zero-Failure:** kept. An answer that was prepared for a case can stay in line only when that case has already failed. The run is red then in any case, and the limits above say which failure to read. It can never turn a green run red.
- **Attributed Statements Trace to Their Source:** taken. The papers named a person's confirmation without a source. They now name the place in the code where the rule and its reason are written.

## Second-pass review

**Reviewer:** No Security Stalls (non-author) read the test file in the commit itself. CODE PASS (31 December 2026): the first delivery is really held inside the hand-on and the repeat is asked only after that was seen, the refusal is checked with its reason, and the late case demands exactly two deliveries in order with only the second one marked.
