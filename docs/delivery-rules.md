# Delivery rules

Current version: **`delivery-rules-v3`**. The code is in
[`delivery-metrics.ts`](../apps/api/src/delivery/delivery-metrics.ts). Delivery metrics
are observations only and never change the technical score.

## Validation status

**Partly validated.** CT-11 (#12) asks for about 10 varied real recordings compared
with hand counts. That was not done. Nobody listened to recordings and counted, so
the tables below are not hand counts, and the issue needs the team's agreement before
closing. Instead:

- Pace and word counts were checked on 9 real recordings against the scripts that were
  read, and on 8 synthetic clips against values measured from the audio.
- Pause counts were checked only on the synthetic clips.
- Filler counts are only weakly checked, and detection is a known limit.
- Natural, unscripted speech has not been tested.

## Formulas

Word timings come from AssemblyAI. Words are sorted by start time, then end time, then
text, so input order cannot change the result.

| Metric            | Rule                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------ |
| `fillerCount`     | Tokens on the filler list, after lower-casing and removing punctuation               |
| `wordCount`       | Non-filler tokens. Each part of a hyphenated token counts (`depth-first` = 2)        |
| `speakingTimeMs`  | Last word's end minus first word's start. **This includes pauses**, despite the name |
| `wordsPerMinute`  | `wordCount / minutes`, rounded to 1 decimal place. Fillers are excluded              |
| `fillerPerMinute` | `fillerCount / minutes`, rounded to 1 decimal place                                  |
| `pauseCount`      | Gaps of at least 500 ms between one word's end and the next word's start             |
| `longPauseCount`  | Gaps of at least 2000 ms. These are also counted in `pauseCount`                     |
| `meanPauseMs`     | Mean length of the counted pauses, rounded to a whole number                         |

Silence before the first word and after the last word is ignored. Fillers count as
words when finding gaps, so an `um` between two silences gives two shorter gaps.

## Thresholds

| Threshold               | Value  | Effect                                                  |
| ----------------------- | ------ | ------------------------------------------------------- |
| `pauseMs`               | 500    | Shortest gap counted as a pause                         |
| `longPauseMs`           | 2000   | Shortest gap counted as a long pause                    |
| `slowWpm`               | 110    | Below this, pace is reported as slow                    |
| `fastWpm`               | 170    | Above this, pace is reported as fast                    |
| `frequentFillersPerMin` | 4      | At or above this, fillers are reported as frequent      |
| `frequentLongPauses`    | 3      | At or above this, long pauses are reported              |
| `minSpeechForRateMs`    | 30 000 | Below this, fillers are reported as a count, not a rate |

CT-11 did not change these values. The data showed no clear need, and tuning them on
one reader and one synthetic voice would not be justified. The 110–170 range still
has no outside source and should be reviewed with pilot data.

## Filler words

`um`, `umm`, `uh`, `uhh`, `uhm`, `er`, `erm`, `ah`, `hmm`, `mm`, `mhm`

The list is in [`fillers.ts`](../apps/api/src/common/text/fillers.ts). It leaves out
words such as `like`, `so` and `you know`, because they often carry meaning. A lone `m`
is also left out, because it is a common variable name in technical answers.

Content grading uses the same list to remove fillers. Changing it also changes the
text sent to the grader, so check grading before changing it.

## Versions

Change `DELIVERY_RULES_VERSION` whenever a formula, threshold or filler word changes.
Saved rows keep the version they were computed with and are not recomputed, so
compare numbers only within one version. The research export includes the version.

| Version | Change                                                                       |
| ------- | ---------------------------------------------------------------------------- |
| v1      | First rules                                                                  |
| v2      | No per-minute filler rate in the feedback for answers under 30 seconds (#60) |
| v3      | Hyphenated tokens count as their parts; sorting has a full tie-break (CT-11) |

## Results: real recordings against scripts

Recordings R02–R10 from [CT-09](transcription-acceptance.md), one team member reading
prepared answers. Each reference is the part of the script that was actually read,
worked out from where the transcript stops. Each cell is reference / app, using v3.

The script shows what was meant to be said, not what was said. The reader may have
added or skipped words, and the audio is deleted, so differences cannot be assigned
to the app or the reader. Pace uses the app's time for both columns. R01 had no script.

| Code | Words   | Pace (wpm)    | Fillers | Pace label          |
| ---- | ------- | ------------- | ------- | ------------------- |
| R02  | 69 / 69 | 96.1 / 96.1   | 0 / 1   | Same                |
| R03  | 75 / 76 | 122.0 / 123.6 | 0 / 0   | Same                |
| R04  | 69 / 69 | 110.6 / 110.6 | 1 / 1   | Same                |
| R05  | 89 / 88 | 117.1 / 115.8 | 1 / 0   | Same                |
| R06  | 79 / 79 | 106.2 / 106.2 | 1 / 1   | Same                |
| R07  | 75 / 75 | 133.8 / 133.8 | 1 / 1   | Same                |
| R08  | 55 / 57 | 125.2 / 129.7 | 0 / 0   | Same                |
| R09  | 57 / 57 | 94.4 / 94.4   | 1 / 0   | Same                |
| R10  | 68 / 69 | 108.9 / 110.5 | 1 / 0   | Differs (slow / ok) |

Total: 636 script words and 639 app words (+0.5%). The largest difference on one
answer was 2 words (R08, 3.6%). R10 sits on the 110 line, so one extra word changed its
label.

## Results: synthetic clips against measured audio

Eight clips were made with the Windows Zira voice at different speeds and with added
silences, then sent to AssemblyAI with the app's settings. Reference word and filler
counts come from the input text. Reference time and pauses were measured from the audio
samples, in 10 ms frames. Each cell is reference / app, using v3.

| Clip | Purpose        | Words   | Pace (wpm)    | Pauses | Long pauses | Fillers |
| ---- | -------------- | ------- | ------------- | ------ | ----------- | ------- |
| S1   | Slow           | 83 / 83 | 93.0 / 93.2   | 6 / 6  | 0 / 0       | 0 / 0   |
| S2   | Slightly slow  | 77 / 77 | 112.2 / 112.4 | 6 / 6  | 0 / 0       | 0 / 0   |
| S3   | Normal         | 65 / 65 | 137.0 / 136.9 | 4 / 4  | 0 / 0       | 0 / 0   |
| S4   | Brisk          | 83 / 83 | 160.4 / 160.8 | 6 / 6  | 0 / 0       | 0 / 0   |
| S5   | Fast           | 77 / 77 | 194.1 / 194.0 | 6 / 6  | 0 / 0       | 0 / 0   |
| S6   | Very fast      | 83 / 83 | 249.1 / 249.4 | 6 / 6  | 0 / 0       | 0 / 0   |
| S7   | Added pauses   | 77 / 77 | 113.7 / 113.9 | 5 / 5  | 3 / 3       | 0 / 0   |
| S8   | Spoken fillers | 65 / 65 | 152.5 / 152.8 | 0 / 0  | 0 / 0       | 4 / 0   |

Pace labels matched on all eight, and every pause was found (39 of 39). Synthetic
speech has clean silences, so real speech may do worse.

## What changed because of this check

Under v2, AssemblyAI's `last-in-first-out` counted as one word. S2 and S5 lost 7 words,
which lowered pace by about 9% and wrongly labelled S2 as slow. v3 fixes this.
Sorting by start time alone also let two words with the same start time make the
result depend on input order. v3 fixes that too.

## Known limits

- **Filler detection is unreliable.** Of 6 scripted `um`s in the read parts, 3 appeared
  in the transcripts, though the reader may have skipped some. One `um` in R02 was not
  in the script. All 4 synthetic fillers were missing, which may only reflect the voice.
  A filler missing from the transcript cannot be counted, and adding to the list
  cannot fix that. Treat `fillerCount` as a lower limit.
- **Pauses can be hidden inside a word.** In R05, `arithmetic` was timed at 3.5 seconds
  with low confidence (0.62). Any silence inside that time is not counted, and the cause
  cannot be checked because the audio is deleted.
- **Stray tokens count as words.** R01 ended with a lone `m`.
- **Small differences near a threshold can change a label**, as in R10.
- **The sample is small:** one reader and one synthetic voice. Results do not cover
  other accents, or noisy rooms.

## Repeatability

[`delivery-samples.spec.ts`](../apps/api/src/delivery/delivery-samples.spec.ts) runs the
saved word timings of S1–S8 from [`delivery-samples.json`](../apps/api/src/delivery/delivery-samples.json).
It checks that each gives the saved numbers, gives them again over 100 runs, and gives
them with the words in reverse order. It also checks words with the same start time.
Delivery metrics use no randomness, clock or outside service. The audio clips themselves
are not kept.
