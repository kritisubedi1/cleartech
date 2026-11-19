# CT-21: technical terms and accents

Checks how well transcription handles technical terms when different people say them.
All three team members read **the same script**, so the results can be compared.

## Steps (each team member)

1. Reply "I agree" to the consent note in Yixuan's reading script.
2. Record each of the five passages as its own file, in a quiet room, at a normal interview
   pace and in your normal accent. Read only the passage text, not its heading. On a Mac,
   QuickTime Player > File > New Audio Recording saves an `.m4a` file. Name the files with
   your initials (`KS-S01.m4a` to `KS-S05.m4a`) and keep them **outside the repo**.
3. The passage text is in `docs/ct21-script/S01.txt` to `S05.txt`. Run one check per passage
   (about 1 minute each, uses 2 AssemblyAI jobs):

   ```
   npm run transcribe:check -- ~/Desktop/KS-S01.m4a docs/ct21-script/S01.txt "Speaker 1"
   ```

   Use "Speaker 1", "Speaker 2", "Speaker 3" as labels, not names.
4. The result is printed and saved in `analysis/out/ct21/` (not committed).
   Both AssemblyAI copies are deleted at the end. Delete the recordings once all three
   speakers are done.

## What it measures

The recording is transcribed twice: once **without** key terms and once **with** the
question-bank key terms. Each transcript is compared with the script:

- **Word error rate**: wrong, missing and extra words, divided by the words in the script.
  Fillers ("um", "uh") are ignored, and "O(1)" counts the same as "O of one".
- **Technical terms correct**: every key term from the question bank that appears in the
  script, and what the transcript had instead when it was wrong.

Note: in the app each answer only sends its own question's key terms plus the spoken
Big-O forms and data structure names. This test sends the key terms of all 30 questions,
so the "with key terms" run is a slightly broader version of what the app does.

## Results

Each row adds up the five passages (S01 to S05) for one speaker: errors divided by the 479
words in the script, and technical terms correct out of the 82 key-term uses in the script.

| Speaker | WER without | WER with | Terms correct without | Terms correct with | Terms still wrong |
|---|---|---|---|---|---|
| Speaker 1 | 2.7% (13/479) | 2.5% (12/479) | 81/82 | 82/82 | none |
| Speaker 2 | 7.9% (38/479) | 6.3% (30/479) | 72/82 | 78/82 | queue, FIFO, logarithmic, O of n |
| Speaker 3 | 6.5% (31/479) | 6.7% (32/479) | 74/82 | 74/82 | O of n (×5), O of one (×2), hash function |

### Speaker 1, by passage

| Passage | WER without | WER with | Terms without | Terms with |
|---|---|---|---|---|
| S01 Stacks and queues | 0.0% | 0.0% | 13/13 | 13/13 |
| S02 BFS and DFS | 0.0% | 0.0% | 17/17 | 17/17 |
| S03 Cycle in a linked list | 3.1% | 1.0% | 22/23 | 23/23 |
| S04 Hash tables | 7.7% | 7.7% | 16/16 | 16/16 |
| S05 Top k with a min-heap | 2.9% | 3.9% | 13/13 | 13/13 |

Notes on Speaker 1:

- The only term missed without key terms was "hash set", written as "HashSet". With key
  terms it came out as "hash set". This is a spelling difference more than a mishearing.
- Every other error is an ordinary word, not a technical term. For example "if" became "for"
  and "lookups take" became "look up key takes" in S04.
- Some errors are the reader's own slips, not transcription errors. In S05 the speaker
  restarted a sentence ("it is- if it is larger"), which counts as extra words. We did not
  listen back to separate the two, so the WER is an upper bound on transcription error.
- Key terms made no difference to the WER overall (2.7% vs 2.5%); their benefit here is
  small because the model already got nearly every term right.

### Speaker 2, by passage

Recorded with a laptop microphone.

| Passage | WER without | WER with | Terms without | Terms with |
|---|---|---|---|---|
| S01 Stacks and queues | 12.1% | 10.1% | 10/13 | 11/13 |
| S02 BFS and DFS | 7.9% | 5.6% | 16/17 | 17/17 |
| S03 Cycle in a linked list | 3.1% | 1.0% | 21/23 | 23/23 |
| S04 Hash tables | 5.5% | 4.4% | 16/16 | 16/16 |
| S05 Top k with a min-heap | 10.8% | 9.8% | 9/13 | 11/13 |

Notes on Speaker 2:

- Key terms helped most for this speaker: terms correct went from 72/82 to 78/82 and the
  WER from 7.9% to 6.3%. Fixed by key terms: "enqueue" (heard as "in"), "depth-first
  search" ("deep first search"), "fast pointer" ("first pointer"), "min-heap" ("mini heap")
  and "stream" ("string").
- In S01, "A queue is FIFO" came out as "A is Q, is first in first out" without key terms
  and "A is queue, is first in first out" with them. "FIFO" was missing in both runs.
- In S05, "logarithmic" came out as "logical" in both runs. "O of n log k" came out as
  "O of log k" in both runs, which may be a reading slip rather than a transcription error.
- Some other errors are likely reading slips, for example "First, the heap root" for
  "After that, the heap root" in S05.

### Speaker 3, by passage

| Passage | WER without | WER with | Terms without | Terms with |
|---|---|---|---|---|
| S01 Stacks and queues | 4.0% | 4.0% | 13/13 | 13/13 |
| S02 BFS and DFS | 5.6% | 6.7% | 17/17 | 17/17 |
| S03 Cycle in a linked list | 10.2% | 10.2% | 19/23 | 19/23 |
| S04 Hash tables | 7.7% | 7.7% | 13/16 | 13/16 |
| S05 Top k with a min-heap | 4.9% | 4.9% | 12/13 | 12/13 |

Notes on Speaker 3:

- Seven of the eight missed terms are Big-O forms written as "order of n" and "order of
  one" instead of "O of n" and "O of one". Both runs gave the same words, so the speaker
  most likely said "order of", which is a correct way to read Big-O. The check counts it
  as a miss because it compares against the script. Counting it as correct gives 81/82.
- The other miss, "hash function" heard as "hash table function" in S04, was the same in
  both runs, so it is probably also how the passage was read.
- Key terms made no difference for this speaker (6.5% vs 6.7% WER, 74/82 terms both ways).

### Summary

- Technical terms were transcribed correctly in most cases for all three speakers: 82, 78
  and 74 out of 82 with key terms.
- Key terms clearly helped one speaker (Speaker 2: 72 to 78 terms correct) and made little
  or no difference for the other two, whose terms were already mostly right.
- Several misses are not recognition errors: reading slips, and Big-O read as "order of n".
  The grader should accept "order of n" as a correct answer, but the delivery and term
  analysis should be aware that students say Big-O in different ways.
- The WER mixes transcription errors with reading slips, and the speakers used different
  microphones, so differences between speakers are not only about accent.

Three speakers is a small sample, so report these as early findings, not a general result.
