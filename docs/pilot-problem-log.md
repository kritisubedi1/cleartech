# CT-30: Pilot problem log

**Purpose:** Record technical problems during pilot sessions for the final report.  
**Privacy:** Use **participant codes only** (P01, P02, …). Never write names, emails, or MUN IDs here.  
**Offline only:** The name ↔ code schedule stays in a private team file / paper log, not in git.

Related: `docs/pilot-protocol.md`, issue #30.

## How to use

1. Before each session day, note the pilot software version (git tag, e.g. `v1.0.5-pilot`).
2. During / after each session, add a row for anything that went wrong or needed a workaround.
3. If nothing went wrong for a participant, you can skip a row or write “none”.
4. Keep filling this through CT-30 until you have ≥30 COMPLETE answers.

## Session day header (copy per day)

| Field | Value |
|---|---|
| Date | |
| Pilot tag / commit | |
| Facilitator | |
| Operator | |
| App URL (localhost or tunnel) | |
| Notes | |

## Problem log

| Date | Time | Participant code | Track | Question slug (if known) | What happened | What we did | Blocking? (Y/N) | Follow-up issue # |
|---|---|---|---|---|---|---|---|---|
| Nov 23 | morning | P01, P02 | | | Team test sessions were saved in the pilot database. | Dropped from the analysis with `--exclude P01,P02`. Not graded. | N | |
| Nov 28–29 | | | | | Participant on a phone was locked out ("Too many attempts", 15 min): the page reloaded when they switched to Gmail for the code, so they asked for a new code several times. | Waited out the lock. Advised a laptop with Gmail in a second tab and pressing Send code once; the operator can read the code from the API terminal. | N | |
| Nov 28–29 | | | | | The welcome page showed the 2D robot instead of the 3D one: the 4.1 MB model loads slowly through the tunnel. | No action during the pilot. Fixed in PR #106 (model cut to 1.57 MB), merged Nov 28, not deployed to the pilot laptop until the pilot closes. | N | #106 |
| | | | DSA | | One answer ended as FAILED. | Not included in the analysis (the plan excludes FAILED answers). | N | |

## Running totals (update after each day)

| Metric | Count |
|---|---|
| Confirmed slots (offline schedule) | |
| Sessions started | |
| Participants with ≥1 COMPLETE answer | |
| COMPLETE answers (all tracks) | |
| FAILED answers that recovered via Try again | |
| FAILED answers skipped / rescheduled | |
| Withdrawals | |

**CT-30 definition of done:** at least **30** COMPLETE answers, and this problem log kept for the final report.

## End-of-pilot summary (fill when CT-30 closes)

- Total COMPLETE answers: ____
- Main recurring problems: ____
- Issues opened from this log: ____
- Anything still open before human grading (CT-31): ____
