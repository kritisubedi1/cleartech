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

1. Pin the model to `claude-sonnet-5-5` (`ANTHROPIC_MODEL`) and ask for the grade as
   **structured output**: a JSON schema sent in `output_config.format`, so the reply
   always has the right shape, then validated again with Zod.
   - We first used a forced `submit_grade` tool (`tool_choice: tool`) with
     `temperature: 0`. The CT-04 real-provider test showed Claude Sonnet 5.5 rejects
     both with a 400 error, which its migration guide confirms.
   - Sonnet 5.5 thinks before answering by default. We use `effort: medium` and
     `max_tokens: 8000` so thinking can't cut the grade off; a refusal or a cut-off
     reply fails without retrying.
   - With no `temperature` setting, the same answer can get slightly different grades
     on different runs. The sample review below should note any instability.
2. Clamp and snap points in `normalizeGrade` so a bad model response can never
   store a score outside the rubric.
3. Retry in two layers that never stack (`grader-retry.ts`):
   - the Anthropic SDK retries rate limits, overload, network errors and timeouts
     (`maxRetries: 2`, `timeout: 60s`, so a slow request is cancelled, not abandoned);
   - our code retries bad model output (no text, not JSON, wrong shape) up to
     3 attempts.
   Setup mistakes such as a wrong API key or model name (400/401/403/404) fail at once.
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
(9 per track for CT-20: fully correct, paraphrased, partial, misconception,
fluent-but-wrong, hesitant-but-correct, self-corrected, very-short, very-long).
Full results tables and failure cases go in `docs/grading-evaluation.md`.

| Track | Sample ids reviewed | Reviewer | Reasonable? | Notes |
|---|---|---|---|---|
| DSA | dsa-* | | | |
| COMPLEXITY | cpx-* | | | |
| OOD | ood-* | | | |
| SYSTEMS | sys-* | | | |

Paste a short results summary (score vs expected range, latency) after the run,
or link the filled tables in `docs/grading-evaluation.md`.

## Freeze criteria

- [ ] `npm run grade:samples` completed with real Claude
- [ ] A teammate reviewed 5 samples per track and agreed grades look reasonable
- [ ] No stored score can exceed the rubric (`normalizeGrade` + unit tests)
- [ ] `GRADER_PROMPT_VERSION=v1` left unchanged after the final prompt tweak
