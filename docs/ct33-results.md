# CT-33: extra check on the CT-23 practice answers

**Issue:** part of #33 · **Data:** the five CT-23 practice answers (Systems track)

This is a small extra check, done before pilot grading was finished. The main CT-33 result
comes from the pilot answers (`analysis/agreement.py`).

## How to regenerate

```bash
npm run grade:ct23                                     # AI grades each answer 5 times (needs ANTHROPIC_API_KEY)
analysis/.venv/Scripts/python analysis/ct23_agreement.py   # all tables and the chart
```

The second command rebuilds everything in `analysis/ct23/results/` from the saved scores,
without calling the AI again. On macOS/Linux use `analysis/.venv/bin/python`.

Inputs (no participant data, safe in git):

- `analysis/ct23/practice-answers.json`: the five answers
- `analysis/ct23/human-scores.csv`: Grader A and Grader B scores from CT-23
- `analysis/ct23/ai-scores.csv`: AI scores, 5 runs per answer

## What we did

Before the pilot grading was finished, we ran a quick check on the five CT-23 calibration
answers (see "Changes" in `analysis-plan.md`). The answers
were written to sound like spoken student answers, with typical mistakes mixed in. Two team
members graded them on their own against the locked rubrics. The AI grader then graded the
same answers with the same rubrics, the production prompt (v2) and model
(`claude-sonnet-5-5`), five times each. We use the median of the five runs as the AI score.

## Results

### Agreement on 15 criteria

| Pair | Same score | Within 0.5 | Mean difference per criterion | Total difference |
|---|---|---|---|---|
| Grader A vs Grader B | 11 / 15 (73%) | 15 / 15 | 0.13 points | A gave 2 points less |
| AI vs Grader A | 12 / 15 (80%) | 15 / 15 | 0.10 points | AI gave 0.5 points more |
| AI vs Grader B | 12 / 15 (80%) | 15 / 15 | 0.10 points | AI gave 1.5 points less |

### Totals

| Answer | Max | Grader A | Grader B | AI |
|---|---|---|---|---|
| TCP vs UDP | 4 | 3 | 4 | 3 |
| Processes vs threads | 4 | 4 | 4 | 4 |
| Mutex vs semaphore | 4 | 2.5 | 2.5 | 2.5 |
| Deadlock | 6 | 4.5 | 5 | 4.5 |
| Race conditions | 4 | 3.5 | 4 | 4 |
| **Total** | **22** | **17.5** | **19.5** | **18** |

![Totals](../analysis/ct23/results/totals.png)

### Main finding

On these five answers the AI agreed with each human grader **at least as well as the two
humans agreed with each other** (80% vs 73% exact match, never more than 0.5 apart). Its total
(18 / 22) falls between the two graders (17.5 and 19.5). By the rule in the analysis plan
(no more than 0.10 below human-human), the AI would count as "comparable to a human grader".
The sample is far too small to make that claim in general (see Limitations).

### Where the AI differed

| Answer and criterion | A | B | AI | What happened |
|---|---|---|---|---|
| TCP vs UDP, tcp-reliable | 2 | 2 | 1.5 | AI took 0.5 off; both humans gave full marks |
| TCP vs UDP, udp-lightweight | 0.5 | 1 | 1 | AI did not deduct for "UDP is less secure" |
| Race conditions, prevention | 0.5 | 1 | 1 | AI did not deduct for the `volatile` misconception |

In two of the three cases the answer had a correct idea **and** a misconception listed in the
rubric. After CT-23 the graders agreed to take 0.5 off in that case (rule 1), but that rule
was written for human graders and is not in the AI prompt. So the AI behaved like Grader B
did before the rule was agreed. Adding rule 1 to the prompt is the obvious next step.

### AI consistency

The AI gave the same total in all five runs for three answers. For the other two it moved by
0.5 points in one run out of five (TCP vs UDP: 3 to 3.5; Mutex vs semaphore: 2.5 to 2).

### Transcription and delivery

Not measured. The practice answers are text, not recordings, so there was no transcription
or delivery data. Earlier transcription checks are in `ct21-accent-test.md` and
`transcription-acceptance.md`.

## Limitations

- **Very small sample.** Five answers and 15 criteria, all from one track (Systems). One
  changed score moves the match rate by about 7 points. ICC, kappa and confidence intervals
  are not meaningful at this size, so we did not report them.
- **Practice answers, not participants.** They were written with AI help, so they may be
  cleaner and more predictable than real spoken answers. The pilot answers are the main test.
- **No speech.** Without recordings we could not test the full pipeline: accents,
  transcription errors of technical terms, and delivery feedback were not part of this test.
- **Graders are team members.** Both human graders helped build the project and knew the
  rubrics well, so they may agree more with each other (and with the rubric wording) than
  outside graders would.
- **Grading rules.** The rules agreed after CT-23 apply to the human graders only. The AI
  was not given them, which explains two of its three differences.
