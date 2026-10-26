# CT-20: AI grading quality evaluation

**Related:** GitHub issue #21, depends on #11 (Claude rubric grading) and #17 (locked rubrics)  
**Prompt version under test:** `v1` (`GRADER_PROMPT_VERSION`)  
**Samples:** `apps/api/src/content-grading/samples/grader-samples.json` (synthetic only; no participant data)

## Goal

A successful API call does not prove grades are right. We check Claude against
transcripts where we already know a reasonable score band, then measure how much
the same transcript’s score moves across repeated runs.

## Method

1. One representative locked/bank question per track (DSA, COMPLEXITY, OOD, SYSTEMS).
2. Nine synthetic spoken-style transcripts per question:
   fully correct, paraphrased, partial, common misconception, fluent but wrong,
   hesitant but correct, self-corrected, very short, very long.
3. Each sample has an `expectedTotalMin` / `expectedTotalMax` range.
4. Run once through the real model (`npm run grade:samples`) and record misses.
5. Consistency: 10 fixed sample ids × 5 runs (`npm run grade:consistency`).
6. If a miss is systematic, fix the **rubric** or **prompt** (bump
   `GRADER_PROMPT_VERSION` on prompt edits) and re-run.

### Commands

```bash
# in apps/api .env: USE_FAKE_PROVIDERS=false and a real ANTHROPIC_API_KEY
npm run grade:samples
npm run grade:consistency
# optional: CONSISTENCY_RUNS=5 npm run grade:consistency
```

Raw JSON lands in `analysis/out/grader-samples/` (gitignored). Paste summary
tables below after each run; do not commit raw API dumps with usage tokens if
they are not needed for the report.

## Sample set

| Track | Question slug | Samples | Max score |
|---|---|---|---|
| DSA | `dsa-detect-cycle-linked-list` | `dsa-*` (9) | 4 |
| COMPLEXITY | `complexity-binary-search-time-space` | `cpx-*` (9) | 10 |
| OOD | `ood-prefer-composition` | `ood-*` (9) | 10 |
| SYSTEMS | `systems-process-vs-thread` | `sys-*` (9) | 4 |

Consistency subset (`consistencySampleIds` in the JSON): 10 transcripts spanning
tracks and answer shapes.

## Results — score vs expected range

_Fill after `npm run grade:samples`. Mark **NO** rows as failure cases below._

| Sample id | Track | Label | Score | Expected | In range? | Latency (ms) |
|---|---|---|---|---|---|---|
| | | | | | | |

**Run metadata:** model `________` · prompt `v1` · date `________` · runner `________`

### Summary counts

| | Count |
|---|---|
| Samples graded | |
| In expected range | |
| Out of range | |
| API failures | |

## Results — consistency (10 × 5)

_Fill after `npm run grade:consistency`._

| Sample id | Scores (5 runs) | Spread (max−min) | Distinct scores | Always in expected range? |
|---|---|---|---|---|
| | | | | |

**Aggregate:** mean spread `________` · max spread `________` · date `________`

### Consistency notes

- Decision 0005 notes Sonnet 5.5 has no usable `temperature: 0` for this path, so
  small run-to-run differences are expected.
- Treat spreads of **0–1 point** on a 4-point rubric (or **≤1** on a 10-point
  rubric) as acceptable noise unless they cross an expected-range boundary.
- Larger spreads or range crossings → investigate prompt/rubric before the pilot.

## Known failure cases

_Record every out-of-range grade or unstable sample. Fix or accept with rationale._

| Sample id | Observed | Expected | Likely cause | Action taken |
|---|---|---|---|---|
| _(none yet — pending real-model run)_ | | | | |

## Prompt / rubric changes from this evaluation

| Change | Where | Prompt version bump? |
|---|---|---|
| _(none yet)_ | | |

## Freeze / report checklist

- [x] Sample answer set committed (synthetic, no participant data)
- [ ] `npm run grade:samples` completed with real Claude; table filled above
- [ ] `npm run grade:consistency` completed (10 × 5); table filled above
- [ ] Out-of-range and unstable cases listed with actions
- [ ] Teammate spot-check of a few grades (optional but useful before pilot)
- [ ] Final-report excerpt can cite this doc’s tables and failure cases
