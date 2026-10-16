# Decision 5: Content-Grader Prompt v1

**Status:** Proposed (freeze after teammate review of sample grades)  
**Date:** October 2026  
**Related:** GitHub issue #10, depends on #5 (real-provider POC)

## Context

ClearTech grades spoken technical answers with Anthropic Claude against a
question-specific rubric. The model must return structured per-criterion scores
with a short justification and a transcript evidence quote. Filler words are
stripped before grading so delivery habits cannot change the technical score.

## Decision

1. Use tool-forced structured output (`submit_grade`) plus Zod validation.
2. Clamp and snap points in `normalizeGrade` so a bad model response can never
   store a score outside the rubric.
3. Retry up to 3 times on timeouts, rate limits, refusals, missing tool calls,
   and invalid tool payloads (`grader-retry.ts` + SDK `maxRetries`).
4. Persist `model`, `promptVersion` (`GRADER_PROMPT_VERSION`), `latencyMs`, and
   `rawResponse` on every `ContentGrade`.
5. Freeze the prompt as **v1** after a teammate reviews 5 sample answers per
   track and agrees the grades are reasonable.

Any later prompt edit must bump `GRADER_PROMPT_VERSION`.

## Sample review checklist

Run (costs API credits; not part of CI):

```bash
# in .env: USE_FAKE_PROVIDERS=false and a real ANTHROPIC_API_KEY
npm run grade:samples
```

Samples live in `apps/api/src/content-grading/samples/grader-samples.json`
(5 per track: fully correct, paraphrased, partial, misconception, fillers-only).

| Track | Sample ids reviewed | Reviewer | Reasonable? | Notes |
|---|---|---|---|---|
| DSA | dsa-* | | | |
| COMPLEXITY | cpx-* | | | |
| OOD | ood-* | | | |
| SYSTEMS | sys-* | | | |

Paste a short results summary (score vs expected range, latency) after the run.

## Freeze criteria

- [ ] `npm run grade:samples` completed with real Claude
- [ ] A teammate reviewed 5 samples per track and agreed grades look reasonable
- [ ] No stored score can exceed the rubric (`normalizeGrade` + unit tests)
- [ ] `GRADER_PROMPT_VERSION=v1` left unchanged after the final prompt tweak
