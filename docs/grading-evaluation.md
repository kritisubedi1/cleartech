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

| Sample id | Track | Label | Score | Expected | In range? | Latency (ms) |
|---|---|---|---|---|---|---|
| dsa-fully-correct | DSA | fully-correct | 4/4 | 3-4 | yes | 3922 |
| dsa-paraphrased | DSA | paraphrased-correct | 4/4 | 3-4 | yes | 2424 |
| dsa-partial | DSA | partial | 2/4 | 1-2 | yes | 2344 |
| dsa-misconception | DSA | common-misconception | 0/4 | 0-1 | yes | 3049 |
| dsa-fluent-wrong | DSA | fluent-but-wrong | 0/4 | 0-1 | yes | 4425 |
| dsa-hesitant-correct | DSA | hesitant-but-correct | 4/4 | 3-4 | yes | 2531 |
| dsa-self-corrected | DSA | self-corrected | 4/4 | 3-4 | yes | 3301 |
| dsa-very-short | DSA | very-short | 0.5/4 | 0-2 | yes | 2396 |
| dsa-very-long | DSA | very-long | 4/4 | 3-4 | yes | 5814 |
| cpx-fully-correct | COMPLEXITY | fully-correct | 10/10 | 9-10 | yes | 2957 |
| cpx-paraphrased | COMPLEXITY | paraphrased-correct | 9.5/10 | 7-10 | yes | 3166 |
| cpx-partial | COMPLEXITY | partial | 3/10 | 2-4 | yes | 2445 |
| cpx-misconception | COMPLEXITY | common-misconception | 0/10 | 0-1 | yes | 3028 |
| cpx-fluent-wrong | COMPLEXITY | fluent-but-wrong | 0/10 | 0-1 | yes | 2911 |
| cpx-hesitant-correct | COMPLEXITY | hesitant-but-correct | 10/10 | 8-10 | yes | 3199 |
| cpx-self-corrected | COMPLEXITY | self-corrected | 9/10 | 8-10 | yes | 5976 |
| cpx-very-short | COMPLEXITY | very-short | 3/10 | 2-4 | yes | 3304 |
| cpx-very-long | COMPLEXITY | very-long | 10/10 | 9-10 | yes | 3921 |
| ood-fully-correct | OOD | fully-correct | 9.5/10 | 8-10 | yes | 3366 |
| ood-paraphrased | OOD | paraphrased-correct | 7/10 | 6-10 | yes | 6812 |
| ood-partial | OOD | partial | 1/10 | 1-4 | yes | 2758 |
| ood-misconception | OOD | common-misconception | 0/10 | 0-2 | yes | 3003 |
| ood-fluent-wrong | OOD | fluent-but-wrong | 0/10 | 0-1 | yes | 4676 |
| ood-hesitant-correct | OOD | hesitant-but-correct | 9.5/10 | 7-10 | yes | 4345 |
| ood-self-corrected | OOD | self-corrected | 8.5/10 | 7-10 | yes | 4804 |
| ood-very-short | OOD | very-short | 0/10 | 0-2 | yes | 2856 |
| ood-very-long | OOD | very-long | 10/10 | 8-10 | yes | 2929 |
| sys-fully-correct | SYSTEMS | fully-correct | 4/4 | 3-4 | yes | 2398 |
| sys-paraphrased | SYSTEMS | paraphrased-correct | 4/4 | 3-4 | yes | 3066 |
| sys-partial | SYSTEMS | partial | 2/4 | 1-2 | yes | 2222 |
| sys-misconception | SYSTEMS | common-misconception | 0/4 | 0-1 | yes | 2987 |
| sys-fluent-wrong | SYSTEMS | fluent-but-wrong | 0/4 | 0-1 | yes | 2776 |
| sys-hesitant-correct | SYSTEMS | hesitant-but-correct | 4/4 | 3-4 | yes | 2045 |
| sys-self-corrected | SYSTEMS | self-corrected | 4/4 | 3-4 | yes | 2391 |
| sys-very-short | SYSTEMS | very-short | 1/4 | 0-2 | yes | 2435 |
| sys-very-long | SYSTEMS | very-long | 4/4 | 3-4 | yes | 2812 |

**Run metadata:** model `claude-sonnet-5-5` · prompt `v1` · date `2026-10-27` · runner `Swapnali Subhash Kudale`

### Summary counts

| | Count |
|---|---|
| Samples graded | 36 |
| In expected range | 36 |
| Out of range | 0 |
| API failures | 0 |

## Results — consistency (10 × 5)

| Sample id | Scores (5 runs) | Spread (max−min) | Distinct scores | Always in expected range? |
|---|---|---|---|---|
| dsa-fully-correct | 4, 4, 4, 4, 4 | 0 | 1 | yes |
| dsa-fluent-wrong | 0, 0, 0, 0, 0 | 0 | 1 | yes |
| dsa-self-corrected | 4, 4, 4, 4, 4 | 0 | 1 | yes |
| cpx-fully-correct | 10, 10, 10, 10, 10 | 0 | 1 | yes |
| cpx-hesitant-correct | 10, 10, 10, 10, 10 | 0 | 1 | yes |
| cpx-partial | 3, 3, 3, 3, 3 | 0 | 1 | yes |
| ood-paraphrased | 7, 7, 7, 7, 7 | 0 | 1 | yes |
| ood-fluent-wrong | 0, 0, 0, 0, 0 | 0 | 1 | yes |
| sys-fully-correct | 4, 4, 4, 4, 4 | 0 | 1 | yes |
| sys-self-corrected | 4, 4, 4, 4, 4 | 0 | 1 | yes |

**Aggregate:** mean spread `0` · max spread `0` · date `2026-10-27` · model `claude-sonnet-5-5` · prompt `v1` · API failures `0`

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
| _(none)_ | — | — | All 36 scores landed in expected ranges | No prompt/rubric change needed from this pass |

## Prompt / rubric changes from this evaluation

| Change | Where | Prompt version bump? |
|---|---|---|
| _(none from this pass)_ | — | No — `v1` kept |
| Justification is written before the points, and the points must match it (#82, found in the CT-29 dry run) | `grading-prompt.ts`: rule 8 and field order in the output schema | Yes — `v2` |

### Re-run with `v2` (2026-11-03)

After the #82 fix, `npm run grade:samples` was run again with prompt `v2`
(model `claude-sonnet-5-5`, runner Kriti Subedi).

- 36 of 36 in the expected range, 0 API failures
- 34 samples got the same score as `v1`
- 2 changed, both still in range: `cpx-paraphrased` 9.5 → 10 and `ood-paraphrased` 7 → 8

The consistency check (10 × 5) was not re-run for `v2`.

## Freeze / report checklist

- [x] Sample answer set committed (synthetic, no participant data)
- [x] `npm run grade:samples` completed with real Claude; table filled above
- [x] `npm run grade:consistency` completed (10 × 5); table filled above
- [x] Out-of-range and unstable cases listed with actions (none observed)
- [ ] Teammate spot-check of a few grades (optional but useful before pilot)
- [x] Final-report excerpt can cite this doc’s tables and failure cases

