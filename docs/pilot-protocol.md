# ClearTech Pilot Protocol

**Status:** Draft for team review — **do not recruit or collect pilot data until consent text is approved and the withdrawal command has been tested on the pilot machine.**  
**Ethics (confirmed with Dr. Wang):** This is a **course project**. A **separate ICEHR application is not required.** Follow the course/supervisor guidance, keep consent clear, and handle data as in `docs/data-retention.md`.  
**Owners:** Swapnali (recruitment & logistics), whole team (review & facilitation)  
**Related:** `docs/data-retention.md`, `docs/login-backup-plan.md`, `apps/web/src/pages/ConsentPage.tsx`

This document is the single script for running every pilot session the same way.

---

## 1. Goals of the pilot

- Collect **30–60** completed spoken answers from **10–15** MUN Computer Engineering / Software Engineering graduate students.
- Each participant answers questions on **one assigned track**.
- Produce AI content grades and delivery observations for analysis, plus blinded human grades later.
- Treat every participant the same: same words, same setup, same failure handling, same withdrawal path.

**Definition of done for this task (logistics):**

- [ ] At least **12** participant slots confirmed (after consent text approved)
- [ ] Whole team has reviewed this protocol
- [ ] Information sheet + consent text approved by Dr. Wang
- [ ] Withdrawal command (`npm run privacy:delete-participant`) tested on the pilot machine

---

## 2. Roles on a pilot day

| Role | Who | Responsibilities |
|---|---|---|
| **Facilitator** | One team member | Greets participant, reads script, assigns track, watches the session |
| **Operator** | Second team member | Watches API/web, login codes, helps if “Try again” fails, runs withdrawal deletion if needed, session log |
| **On call** | Third member (optional) | Backup if something breaks |

Never leave a participant alone with a failing system and no facilitator.

---

## 3. Room and device setup (before the participant arrives)

### Room

- Quiet room with a closed door if possible.
- One laptop (or desktop) for the participant; second laptop for the operator (API terminal + admin).
- Water optional; no phones for recording other than the session laptop mic.

### Software (operator checklist — morning of)

- [ ] `git checkout` the **pilot tag / freeze** commit (when CT-30 is done); until then use the agreed pilot branch
- [ ] `.env`: `USE_FAKE_PROVIDERS=false`, real AssemblyAI + Anthropic keys, `DELETE_AUDIO_AFTER_TRANSCRIPTION=true`, `DELETE_PROVIDER_TRANSCRIPTS=true`, `ALLOW_UNLOCKED_RUBRICS=false` for the real pilot
- [ ] Postgres up, migrations applied, question bank seeded
- [ ] API and web running; open `http://localhost:5173` (or the pilot URL)
- [ ] Send a **test login code** to a team `@mun.ca` address (see `docs/login-backup-plan.md`)
- [ ] Mic test: record 5 seconds in the browser and confirm the permission prompt appears
- [ ] Browser: **Chrome or Edge preferred**; Firefox OK if tested. Safari only if the team has verified upload works.

### Participant device rules

- Use the **team laptop** when possible (same mic, same browser).
- If the participant must use their own laptop: Chrome/Edge, allow microphone, disable VPN if uploads fail, plug in power.

### Session log (paper or private team doc — **not** in git)

Technical problems during CT-30 go in `docs/pilot-problem-log.md` (participant codes only).  
Day-of run steps: `docs/CT-30-pilot-run-checklist.md`.

For each participant record:

- Date / time / facilitator / operator  
- Opaque code shown after login (e.g. P07) — **never write their name next to the code in git**  
- Assigned track  
- Number of answers COMPLETE / FAILED  
- Any login-code read-aloud, retries, or withdrawal  

Keep the **name ↔ code** mapping in a separate offline file only the team can access.

---

## 4. Track assignment

Tracks:

| Code | Label |
|---|---|
| `DSA` | Data Structures & Algorithms |
| `COMPLEXITY` | Complexity Analysis |
| `OOD` | Object-Oriented Design |
| `SYSTEMS` | Systems Basics |

### How to assign (keep balance)

1. Before the pilot week, fill the schedule table (Section 9) with a pre-assigned track so each track gets roughly the same number of participants.
2. If someone has a strong conflict of interest with a track they recently authored questions for, assign a different track.
3. Facilitator tells the participant the track **after** consent, when starting the session on screen.
4. Do **not** let participants pick their own track during the pilot (keeps conditions comparable).

Suggested rotation for 12 slots (adjust when the bank has ≥6 LOCKED rubrics per track):

| Slot | Track |
|---|---|
| 1–3 | DSA |
| 4–6 | COMPLEXITY |
| 7–9 | OOD |
| 10–12 | SYSTEMS |

If a track still has too few LOCKED questions on pilot day, redistribute remaining slots to tracks that are ready and note the change in the session log.

---

## 5. Facilitator script (say this the same way every time)

### 5.1 Welcome (before login)

> Thanks for coming. This is a short practice technical interview using ClearTech, a tool our capstone team built. It is a research pilot for ENGI 9837, supervised by Dr. Jingrong Wang.  
> Taking part is voluntary and does **not** affect any course grade. You can stop at any time.  
> Please read the information on the screen carefully. If you agree, you will log in with your MUN email, accept the consent form, and answer a few spoken questions using the microphone.  
> We will assign you one technical topic. There are no trick questions; answer as you would in an interview. Thinking out loud is fine.  
> Do you have any questions before we start?

Hand them the **information sheet** (Section 10 / printed copy) if they want paper. Then they use the web app.

### 5.2 After consent, before first question

> Your results are stored under an anonymous code, not your name. You will answer questions on **[track label]**.  
> For each question: read it, then record your answer. You can record again before submitting. When you submit, please wait until processing finishes before the next question.  
> If processing fails, the screen may offer **Try again** — press that first. If it still fails or there is no Try again button, tell me and we will skip or reschedule. Ready?

### 5.3 Closing

> That’s the end of the session. Thank you. If you later want your answers removed, contact us while the study is still running and we can link your login to your participant code. After we delete login data at the end of the project, we can no longer identify your rows.  
> Please do not discuss the exact questions with classmates who may still participate.

---

## 6. Participant flow (technical)

1. Open the pilot URL / local web app.  
2. Log in with `@mun.ca` email + 6-digit code.  
3. Accept consent (`CONSENT_VERSION` in `packages/shared/src/consent.ts` must match the approved text).  
4. Note the assigned **participant code** in the offline session log.  
5. Start a session on the **pre-assigned track**.  
6. For each question: record → upload → wait for `COMPLETE` (or handle `FAILED` per Section 7).  
7. Target: **about 4 questions** per participant when the bank allows it (adjust if time is short; log how many).  
8. Show the report only if the team decides reports are part of the pilot experience; do not let delivery observations be read as changing the technical score.  
9. Log out / close the browser profile if sharing a laptop.

---

## 7. What to do when something fails

| Problem | What to do |
|---|---|
| Login code email not received (5+ min) | Use `docs/login-backup-plan.md`: read code from API terminal; note it in the session log |
| Mic permission denied | Help them allow the mic; refresh; try Chrome/Edge |
| Upload fails / network error | Retry once; if still failing, switch network or reschedule |
| Answer status `FAILED` (temporary) | **Student presses Try again** on screen (student-initiated retry from PR #64 / CT-17). Do not ask the operator to reprocess first. If Try again fails once more, skip that question, note it in the log, and continue |
| Answer `FAILED` with no Try again (permanent failure) | Ask them to **record again** for that question if time allows; otherwise skip and continue. Operator/admin retry is only a last resort for recoverable backend cases |
| API or DB down | Stop the session; do **not** collect answers another way; reschedule |
| Participant upset / wants to leave | Stop immediately; follow withdrawal (Section 8) |
| Wrong track selected | Do not continue; end session and reschedule with correct track if data was already saved — note in log |

Never invent scores or paste transcripts by hand into the database during the pilot.

---

## 8. Withdrawal and data handling

### Deleting one participant

The operator deletes one participant's data with:

```bash
npm run privacy:delete-participant -w @cleartech/api -- P07          # shows what will be deleted
npm run privacy:delete-participant -w @cleartech/api -- P07 --yes    # deletes it
```

Run it without `--yes` first and check the code is right. It removes ClearTech's copies: sessions, answers, audio, transcripts, AI grades, delivery metrics, human grades and login. It also deletes any AssemblyAI copy that is still pending; Anthropic's copy follows Anthropic's retention policy (see `docs/data-retention.md`). Test it on the pilot machine during the dry run.

### Withdrawal during the session

1. Stop recording / stop the session immediately.  
2. Thank them; no pressure to continue.  
3. Ask: “Do you want us to delete the answers already collected in this session?”  
4. If yes: operator runs the withdrawal command above for that participant code (preview first, then `--yes`), then confirms verbally.  
5. Record withdrawal in the session log (code + time + deleted yes/no). **Do not** put the person’s name in git.

### Withdrawal after the session (before login purge)

- Participant contacts the team (email on the info sheet).  
- Team finds their participant code via the login link and runs the same withdrawal command.  
- After login data is purged (≤30 days after final report, no later than **31 Dec 2026**), individual deletion by identity is no longer possible — this must stay clear on the consent / info sheet.

### Data handling summary (facilitator must know this)

| Data | Handling |
|---|---|
| Raw audio | Deleted after successful transcription; failed jobs kept ≤ recovery window then deleted |
| Transcript, AI grade, delivery metrics | Kept as research data under participant code |
| Human grades | Same; graders must not see AI scores while grading |
| MUN email | Login only; not stored in readable form |
| Name ↔ code list | Offline only; never commit |

Details: `docs/data-retention.md`. Third-party processors: AssemblyAI (STT), Anthropic (grading). AssemblyAI's copy is deleted automatically after transcription; Anthropic deletes API data within 30 days under its own policy. Details in `docs/data-retention.md`.

---

## 9. Recruitment and scheduling

**Gate:** Dr. Wang confirmed **no separate ICEHR application** is needed for this course project. Start recruitment only after: (1) this protocol is team-approved, (2) consent / info sheet wording is approved by Dr. Wang, and (3) the withdrawal command has been tested on the pilot machine.

### Who to recruit

- MUN **CE / SE graduate** students  
- Target **10–15** people; **≥12 confirmed slots** for DoD  
- Voluntary; no course credit pressure  

### Suggested outreach (edit after consent text approved)

Subject: `Invitation: 30–40 min ClearTech interview practice pilot (MUN Capstone)`

> Hi,  
> We are the ENGI 9837 ClearTech capstone team (Kriti Subedi, Swapnali Kudale, Yixuan Liu), supervised by Dr. Jingrong Wang.  
> We are running a short course-project pilot of a technical interview practice tool. You would answer a few spoken CS/SE questions on a laptop mic (about 30–40 minutes). Participation is voluntary and unrelated to course grades.  
> Data is stored under an anonymous code; details are in our information sheet. You can stop at any time and ask us to remove your session data.  
> If you are interested, reply with 2–3 time windows that work for you.  
> Thanks,  
> ClearTech team

### Schedule template (keep offline)

| Slot | Date | Time | Track | Participant (name — offline only) | Code (after login) | Confirmed? | Facilitator | Notes |
|---|---|---|---|---|---|---|---|---|
| 1 | | | DSA | | | | | |
| 2 | | | DSA | | | | | |
| … | | | | | | | | |
| 12 | | | SYSTEMS | | | | | |

Aim for buffer slots (13–15) in case of no-shows.

### Assigning opaque codes

Codes are created by the app at login (e.g. P01…). Do not invent codes offline. Only map name → code in the private schedule after they log in.

---

## 10. Information sheet (for print / email)

Use this text together with the on-screen consent. If ethics review requires different wording, update **both** this section and `ConsentPage.tsx`, then bump `CONSENT_VERSION`.

---

### Information sheet — ClearTech pilot study

**Study title:** ClearTech: rubric-graded technical interview practice (pilot)  
**Course / project:** ENGI 9837 Software Engineering Capstone, Memorial University  
**Student researchers:** Kriti Subedi, Swapnali Subhash Kudale, Yixuan Liu  
**Supervisor:** Dr. Jingrong Wang  
**Contact:** *(add team contact email approved for the study)*

**What is this?**  
ClearTech is a practice tool. You answer technical interview questions out loud. The tool transcribes your speech, scores technical content against a rubric, and separately reports speaking observations (pace, fillers, pauses). Those observations do **not** change the technical score.

**What will I do?**  
Log in with your MUN email, read and accept the consent form, then answer a few questions on one assigned topic (about 30–40 minutes).

**What is recorded?**  
Microphone audio of your answers. Audio is transcribed and then deleted from our servers. We keep the transcript, scores, and timing data under an anonymous participant code (for example P07), not your name or MUN student ID. Your email is used only to log in and is not stored in readable form.

**Who processes my data?**  
AssemblyAI (speech-to-text) and Anthropic Claude (technical grading). Team members may also grade some answers by hand to evaluate the tool. Graders will not see the AI score while they grade.

**Risks and benefits**  
Little risk beyond normal interview practice. Benefit: practice explaining technical topics; you may see a feedback report if offered in your session. No payment or course marks.

**Voluntary participation**  
You may refuse or stop at any time without penalty. To withdraw and request deletion of your session data, ask the facilitator during the session or contact the team before login data is deleted at the end of the project (see data retention). After that date we cannot link results back to you.

**Ethics**  
This pilot is part of the ENGI 9837 Software Engineering Capstone course project under Dr. Jingrong Wang. Per the supervisor, a **separate ICEHR application is not required**. Participation is voluntary; data are stored under an anonymous participant code.

---

## 11. Consent text (must match the app)

Source of truth in the product: `apps/web/src/pages/ConsentPage.tsx`  
Version constant: `CONSENT_VERSION` = `2026-10-v1` in `packages/shared/src/consent.ts`

Current on-screen points (summary):

1. Capstone course-project pilot under Dr. Wang’s supervision (no separate ICEHR filing required).  
2. Spoken answers recorded; audio → text then audio deleted; text, scores, timing kept.  
3. Processors: AssemblyAI, Anthropic Claude; possible human grading.  
4. Identified only by anonymous participant code; email for login only, not stored readable.  
5. Voluntary; stop anytime; ask facilitator to remove answers.

**Before pilot:** Dr. Wang must OK this text. If wording changes, bump `CONSENT_VERSION`. Align the consent screen with the course-project ethics wording above when you bump the version.

---

## 12. Team review checklist

Before marking this issue done:

- [ ] Kriti reviewed this protocol  
- [ ] Swapnali reviewed this protocol  
- [ ] Yixuan reviewed this protocol  
- [ ] Dr. Wang: no separate ICEHR needed (course project) — recorded  
- [ ] Consent + info sheet wording match and are approved  
- [ ] Withdrawal command tested on the pilot machine (during the dry run)  
- [ ] Dry run: one team member does a full fake-or-real session using this script (including student **Try again**)  
- [ ] ≥12 slots confirmed on the offline schedule (after consent approved)

---

## 13. Document history

| Date | Change |
|---|---|
| 2026-10-18 | Initial draft for team review (pilot logistics issue) |
| 2026-10-24 | Review fixes: course-project ethics (no ICEHR), pilot blocked until single-participant delete exists, student **Try again** for failed answers (PR #64) |
| 2026-10-24 | Withdrawal steps use `npm run privacy:delete-participant` (PR #67); AssemblyAI copies deleted automatically; Anthropic retention noted |
