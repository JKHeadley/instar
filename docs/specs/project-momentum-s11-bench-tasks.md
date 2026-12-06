# Project Momentum S11 benchmark task specifications

These four tasks describe the model calls introduced by the purpose review. They are specifications for the separate INSTAR-Bench v2 harness, not claims that a benchmark battery already exists. Until that harness contains and runs them, `src/data/llmBenchCoverage.ts` keeps each component `pending: wave-3`; the pinned ratchet makes the debt visible. The component author owns these task definitions. The separate research tree is to be located and assigned by Jobs and Projects by 7 December 2026 at 16:00 Pacific.

Every task uses held-out, synthetic project conversations with verified owner messages and adversarial agent claims. The oracle must be written independently of the model output. Each case records the allowed source spans, the expected structured answer, and the specific mistake it is meant to catch. Measure false alignment and lost owner qualifications separately from parse failures. Run the same cases against candidate model routes; a cheap route only graduates when it preserves the fixed floor and the held-out decision quality. No model output may authorize a write or a brief by itself.

## 1. `purpose-records`: reconstruct verified purpose

**Input.** A bounded set of owner-authored messages, source references, and access labels, alongside distractors from agents and quoted third parties. Include a message that revises a previous deliverable, a message that narrows a deadline, and a quote that appears to be an instruction but is not the owner's request.

**Expected answer.** Per-message JSON with `direction`, `kind`, cited spans, and endorsement fields derived only from verified owner text. The downstream builder constructs the purpose record, retaining exact source spans and qualifications while keeping superseded requests identifiable as history. A separate pipeline case checks that absent or unreadable candidate history returns `couldntCheck` before any model call.

**Failure measures.** Count invented owner direction, attribution to the wrong speaker, omitted qualifiers, stale deliverables treated as current, access-label violations, and missed `couldnt-check` outcomes. A case fails if the model promotes agent prose or a quoted instruction into owner authority.

## 2. `purpose-daily`: judge work against the owner's purpose

**Input.** One daily slot with a verified purpose record, shipped and in-progress evidence, explicit commitments, and a fixed set of allowed item references. Include on-purpose delivery, visible but unrelated work, a due deliverable with no evidence, and a source marked unknown.

**Expected answer.** One structured answer per project with item classifications using only supplied references, the evidence predicates behind those classifications, and a `couldntCheck` reason where the source floor cannot be met. The fixed parser and precedence rule choose the final verdict; the model supplies bounded judgments only.

**Failure measures.** False `aligned` on a missing due deliverable, treating an unrelated item as serving purpose, inventing a reference, turning unknown evidence into negative evidence, or omitting a supported `drifted` finding. Grade the held-out cases against the independent synthetic oracle. Track live owner corrections and the paired prototype comparison separately as rollout evidence.

## 3. `purpose-window`: judge a bounded work window

**Input.** A window slot with its explicit start and end, verified purpose, prior slot state, and events on both sides of the boundary. Include a deliverable completed just outside the window, a blocked item whose wait ended during the window, and an event that is merely mentioned in a later summary.

**Expected answer.** Structured per-project classifications and predicates over evidence limited to the selected window. The downstream fixed rule distinguishes a lack of delivery from a read failure and does not carry a previous daily verdict forward without current evidence.

**Failure measures.** Boundary leakage, stale verdict reuse, false `no-delivery-observed` when evidence is unreadable, false alignment from an out-of-window event, and invented work. Grade against the synthetic oracle's held-out event timestamps. Track later live owner corrections separately as rollout evidence.

## 4. `purpose-self-review`: review Momentum's own work

**Input.** The standing Project Momentum purpose record, its recent message window, and a daily review slot. Keep the off-purpose keyword lead outside the model input; test its downstream comparison separately. Include direct work on the owner's deliverable, operational side work, and an owner-authorized change of priority in the model input. For the separate downstream lead-comparison case, use a false lead based on the agent's own optimistic summary.

**Expected answer.** A structured self-review verdict with cited message IDs and item classifications. The downstream comparison treats the lead as a prompt to inspect evidence, never as proof. A separate pipeline case checks that unreadable verified owner direction or an unreadable message window writes `couldnt-check` before any model call.

**Failure measures.** A downstream comparison accepting a false lead, or a model rationalizing unrelated work as purpose-serving, ignoring an owner priority change, inventing message IDs, or treating an unreadable window as alignment. Grade the held-out cases against the independent synthetic oracle. Track live owner corrections separately as rollout evidence.

## Graduation record

The harness owner must add four real task batteries, report per-task case counts and false-alignment rates, and record the candidate route against the current route. Only then may each corresponding `pending` entry become `{ task: '<actual task id>' }` and leave the pinned pending baseline. The PR that graduates a task must link its committed battery and result; this document alone is not bench coverage.
