# CT-23: grader calibration

Before the pilot, the two pilot graders scored the same five practice answers (Systems
track, written by Yixuan Liu) **on their own**, using the locked rubrics, in 0.5 steps.
The original scores below are kept unchanged. The rules agreed afterwards are listed
separately, so later comparisons between graders stay meaningful.

| | Grader A | Grader B |
|---|---|---|
| Name | Kriti Subedi | Swapnali Subhash Kudale |
| Graded on | 2026-11-11 | 2026-11-16 |

## Independent scores

| Answer | Criterion | Max | A | B | Same? |
|---|---|---|---|---|---|
| 1 TCP vs UDP | tcp-reliable | 2 | 2 | 2 | yes |
| | udp-lightweight | 1 | 0.5 | 1 | no |
| | examples | 1 | 0.5 | 1 | no |
| 2 Processes vs threads | memory-model | 2 | 2 | 2 | yes |
| | cost | 1 | 1 | 1 | yes |
| | when-to-use | 1 | 1 | 1 | yes |
| 3 Mutex vs semaphore | mutex | 1 | 1 | 1 | yes |
| | semaphore | 2 | 1 | 1 | yes |
| | use-cases | 1 | 0.5 | 0.5 | yes |
| 4 Deadlock | definition | 1 | 1 | 1 | yes |
| | four-conditions | 3 | 2 | 2 | yes |
| | prevention | 2 | 1.5 | 2 | no |
| 5 Race conditions | definition | 2 | 2 | 2 | yes |
| | example | 1 | 1 | 1 | yes |
| | prevention | 1 | 0.5 | 1 | no |

| Answer | Max | A | B |
|---|---|---|---|
| 1 TCP vs UDP | 4 | 3 | 4 |
| 2 Processes vs threads | 4 | 4 | 4 |
| 3 Mutex vs semaphore | 4 | 2.5 | 2.5 |
| 4 Deadlock | 6 | 4.5 | 5 |
| 5 Race conditions | 4 | 3.5 | 4 |
| **Total** | **22** | **17.5** | **19.5** |

## Agreement

- Same score on **11 of 15 criteria (73%)**.
- Within 0.5 points on **15 of 15 criteria**. No criterion differed by more than 0.5.
- Totals differ by **2 points out of 22 (9%)**.
- All four differences go the same way: Grader B gave the full point where Grader A took
  0.5 off. So the difference is one consistent judgement call, not random disagreement.

## Where the graders differed, and what the rubric says

| Answer and criterion | The judgement call | What the locked rubric says |
|---|---|---|
| 1 udp-lightweight | Correct idea, plus "UDP is less secure" | "UDP is insecure and TCP is secure" is a listed common misconception for this criterion |
| 1 examples | Good UDP examples, TCP example only "most other things" | Asks for "a suitable application **for each** protocol" |
| 4 prevention | Lock ordering is right, but the answer never says it breaks circular wait | Asks for a method **and** to "link it to breaking one of the conditions" |
| 5 prevention | A lock (correct) plus `volatile` (wrong) | "marking the variable volatile makes count plus plus safe" is a listed common misconception |

## Agreed grading rules

1. **Correct idea plus a listed misconception in the same criterion:** take 0.5 off,
   never more than the criterion is worth.
2. **A criterion that asks for something "for each" option:** a missing or vague part
   gets at most half the points.
3. **Grade what the student said, not what they probably meant:** if the rubric asks for
   a link or reason and the student does not state it, take 0.5 off, even if the idea is right.

Under these rules both graders' scores would match on all 15 criteria (Grader A's scores).

## Decision

- [x] Rules 1–3 agreed by both graders (2026-11-18, confirmed in writing by Grader B)
- [ ] Rules shared with any grader added later
