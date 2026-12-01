# Analysis plan (CT-23)

Written **before** the pilot starts, so the statistics are not chosen after seeing the data.
Any change after the first pilot session must be listed under "Changes" at the end, with a reason.

## Research question

When technical correctness is graded separately from delivery, how closely does the
rubric-based AI grading agree with human grading?

The two human graders give the reference point: we compare **AI vs each human** with
**human vs human**. If the AI agrees with each grader about as well as the graders agree
with each other, the AI is doing the job about as well as a second human would.

## Data

- **Included:** pilot answers with status COMPLETE that have an AI grade and two human
  grades. Human-vs-human uses every answer with two human grades.
- **Excluded:** team dry runs, CT-20 samples and CT-23 practice answers (the database is
  reset before the pilot, so none of these are in the pilot export), and answers that FAILED.
- **Graders:** Grader A (Kriti Subedi) and Grader B (Swapnali Subhash Kudale), grading blind
  with the rules agreed in `docs/ct23-grader-calibration.md`. The AI uses prompt v2 and the
  locked rubrics. No rubric, prompt or rule changes during the pilot.
- **Source:** `npm run export:research`, then `python analysis/agreement.py criterion-scores-<date>.csv`.

## Statistics

Total scores are converted to **% of the question's maximum**, so 4-, 6- and 10-point
questions can be compared. Criterion scores are in 0.5 steps.

| Level | Statistic | Why |
|---|---|---|
| Criterion | **Quadratic-weighted Cohen's kappa** (main criterion-level measure) | Agreement beyond chance, where a 0.5 difference counts less than a 2-point one |
| Criterion | Exact match rate | Easy to explain: how often both gave exactly the same points |
| Total | **ICC(2,1), absolute agreement** (main total-level measure) | Agreement on the actual score, not only the ranking |
| Total | Spearman correlation | Do both rank the answers the same way |
| Total | Mean absolute difference (percentage points) | Typical size of the gap |
| Total | Bland-Altman: mean bias and 95% limits of agreement | Does the AI give more or fewer marks, and how far apart can scores be |

For kappa and ICC we report a **95% confidence interval** by resampling answers 1,000 times
(bootstrap), because the sample is small.

## How we will read the results

- Kappa: 0.41–0.60 moderate, 0.61–0.80 substantial, above 0.80 almost perfect (Landis and Koch, 1977).
- ICC: below 0.50 poor, 0.50–0.75 moderate, 0.75–0.90 good, above 0.90 excellent (Koo and Li, 2016).
- **Main comparison:** we say the AI is "comparable to a human grader" if its ICC and kappa
  with **each** human are no more than **0.10 below** the human-vs-human values. Otherwise we
  report how far below it is.
- With 30–60 answers, the confidence intervals will be wide. We report the results as a pilot,
  not as a general claim about the AI.

## Secondary analyses (descriptive only)

- The same statistics for each topic (track), with the number of answers, because each topic
  will only have a few answers.
- Exact match rate for each criterion, to find criteria where the AI or the graders disagree most.
- Direction of the AI's bias (mean AI minus human, in percentage points).

## What we will not do

- Drop answers because the AI and humans disagree on them.
- Change the rubric, the AI prompt or the grading rules once pilot grading starts.
- Look at AI scores before human grading is finished: the Results page only shows answers
  with two human grades, and Grader A does not open it until her own grading is done.

## Changes

| Date | Change | Reason |
|---|---|---|
| 2026-11-29 | Pilot reopened on Nov 28–29, after the planned end, to collect Complexity Analysis answers. | That topic had 0 COMPLETE answers, so per-topic results would have had a gap. |
| 2026-11-29 | P01 and P02 are dropped with `agreement.py --exclude P01,P02`. | They were team test sessions. The plan excludes team dry runs, but these two are in the pilot database, so they are removed in the script where the step is visible. |
| 2026-11-30 | The CT-31 change to three graders (PR #107) was not used. Grading stays as planned: Grader A and Grader B each grade every included answer, including questions they wrote. | #107 was not merged before grading started. |
| 2026-11-30 | The pilot database also holds a separate `assisted_review` schema (AI-assisted reviews, added outside the app on Nov 30). It is not part of the analysis: human grades come only from the Grader page (`human_grades`). | Those scores were produced with AI help, so they are not independent human grades. |
| 2026-12-01 | Added a small extra check on the five CT-23 practice answers: the two human grades from CT-23 plus the AI grader (prompt v2, locked rubrics, 5 runs per answer, median used). It is reported on its own and is not the main CT-33 result, which comes from the pilot. With 5 answers we report exact match, within-0.5 match and mean differences only. Results: `docs/ct33-results.md`. | A quick look at the AI grader on hand-graded answers, done before pilot grading was finished. |
