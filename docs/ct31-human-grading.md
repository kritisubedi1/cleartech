# CT-31: blind human grading of pilot answers

**Issue:** #31 · **Depends on:** #24 (CT-23 calibration), #30 (pilot sessions)

Every completed pilot answer is graded by two team members on their own, so human grades
can be compared with the AI's grades. Each transcript also gets one term check.

## Who grades what

Nobody grades a question they wrote. The author is the `author` field in
`question-bank/*.yaml`. The app compares it with the grader's display name and hides
those answers from that grader.

| Question written by | Graded by |
|---|---|
| Yixuan Liu (10 questions) | Kriti Subedi + Swapnali Subhash Kudale |
| Kriti Subedi (11 questions) | Swapnali Subhash Kudale + Yixuan Liu |
| Swapnali Subhash Kudale (9 questions) | Kriti Subedi + Yixuan Liu |

`dsa-detect-cycle-linked-list` and `systems-process-vs-thread` used to say
"ClearTech team". Kriti added them when the project was first set up, so they now count
as Kriti's.

## Before grading starts (operator, on the pilot laptop)

1. `npm run db:deploy -w @cleartech/api`. This adds the question authors. **Do not
   run `db:seed`** (see `CT-30-pilot-run-checklist.md`).
2. Each grader's display name must be their full name exactly as it appears in the YAML.
   Set it with:
   ```bash
   npm run grader:add -- someone@mun.ca "Kriti Subedi"
   ```
3. Run `npm run grading:status`. It should list all three graders. It should also show
   no "evaluator accounts whose name matches no question author". Such an account sees
   every answer, so rename it or don't use it.

## Rules while grading

- Follow the CT-23 agreed rules in `ct23-grader-calibration.md`:
  1. A correct idea plus a listed misconception: take 0.5 off.
  2. A "for each" criterion with one part missing or vague: at most half the points.
  3. Grade what was said. If a required link or reason is not stated, take 0.5 off.
  A grader who did not take part in CT-23 reads these rules first and ticks
  "Rules shared with any grader added later" in that document.
- Score every criterion in 0.5 steps. Ignore fillers and spoken grammar.
- Don't look at the AI score, the Results page, or another grader's marks until
  `grading:status` says CT-31 is done. Don't discuss individual answers before then.
- Do the term check on the same screen. Record every technical word the transcript got
  wrong. Write nothing if none were wrong, but still save the check. One check per
  transcript is enough; whichever grader comes first does it.

## Checking progress

```bash
npm run grading:status
```

It shows only names and counts, never scores, so graders can run it at any time. It
lists:

- answers with two grades,
- answers without a term check,
- what each grader still has to grade,
- any problems.

**Done** when it prints `CT-31 done: every answer has two grades and a term check.`
