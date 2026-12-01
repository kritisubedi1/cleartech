# Interview call (practice mode)

The interview call makes a practice session feel like a video interview. It's off by default and
was off for the whole pilot, so every participant used the same app.

## What the student sees

1. A "Ready to join?" screen before the call, with a preview of the interviewer and their own
   camera. They pick an interviewer (Alex, Maya or Sam, each drawn differently and with a different
   browser voice they can hear first), a style (friendly, neutral or tough), whether they want
   follow-ups, and how they want to practise: voice only, camera on, or camera and recording.
   They can also skip the interviewer and just record their answers with the plain recorder.
2. A call screen laid out like a video call: the interviewer large on the left, their own camera on
   the right (on a phone it floats in the corner), a call timer, and round controls under the
   tiles: Mute, Captions, End call, Start camera, Record me and Skip. The interviewer is a drawn
   person in a blurred office who blinks and moves their mouth while talking, with a glow and
   moving bars on the name plate while they speak. All of it stops when the computer asks for
   reduced motion.
3. The interviewer says hello and reads the first question out loud. The question is also shown as text, and
   everything they say is shown as captions.
4. The student records their answer with the normal recorder. It's uploaded, transcribed and graded
   exactly like any other answer.
5. When the grade is ready, the interviewer asks **one follow-up** about something the student missed or only
   touched on. The student can answer it or skip it.
6. The interviewer reacts in a sentence or two, then moves on to the next question.
7. At the end the interviewer says goodbye and the student opens their results as usual.

**Recording yourself.** If the student picks "Camera and recording" (or presses Record me during the call), their camera and microphone are
recorded in the browser so they can watch themselves back. A red REC badge shows while it runs.
When they end the call, or the interview finishes, they get a "Download my video" button. The
video is never uploaded or saved by ClearTech: if they don't download it, it's gone when they
leave the page. The browser test checks that no request ever carries video.

The interviewer is clearly labelled as an AI. The voice comes from the student's own browser, so it costs
nothing and nothing is sent anywhere to make it. Students can mute the interviewer and read the captions.

## What stays the same

- The main answers are graded exactly as before: same rubric, same prompt, same pipeline.
- The interview call code (`apps/api/src/interview-call`) never writes to the database and never
  touches grading or delivery.
- Graders and the research data are not affected at all.

## The interviewer's style

The style only changes the tone of the follow-up and the reaction ("warm and encouraging", "polite
and matter-of-fact" or "direct and a little demanding, never rude"). It's sent as `style` with
each follow-up request and added to the prompt. It never touches the main grading.

## The follow-up

`POST /answers/:id/follow-up` sends Claude the question, the student's transcript and the rubric
points they didn't get full marks for. Claude writes one spoken question of at most 30 words. It's
told not to give the answer away, not to mention scores or the rubric, and to ignore any
instructions inside the student's answer.

`POST /answers/:id/follow-up/reply` transcribes the spoken reply with AssemblyAI, asks Claude for a
one or two sentence reaction, and then deletes the audio file and AssemblyAI's copy. **Nothing from
the follow-up is stored or graded.** Each student can make up to 60 of these calls an hour.

With the fake providers (`USE_FAKE_PROVIDERS=true`) Alex uses fixed lines, so it works without keys.

## Turning it on

API, in `.env`:

```env
INTERVIEW_CALL=true
```

Web:

```bash
VITE_INTERVIEW_CALL=on npm run dev:web
```

If only the web switch is on, the call still works, but Alex skips the follow-ups.

For the demo, the camera mirror can be on at the same time (`VITE_CAMERA_MIRROR=on`).

## Recorded interviewer videos (optional)

By default Alex is our robot with the browser voice. To use recorded videos instead (for example
an AI presenter made with HeyGen), put MP4 files in `apps/web/public/interviewer/` and list their
names in `apps/web/src/lib/interviewer-clips.ts`:

- `intro.mp4` and `outro.mp4`
- one per question, named after the question slug, for example `dsa-bfs-vs-dfs.mp4`

Any line without a video falls back to the robot and the browser voice. Follow-ups are written on
the spot, so they always use the browser voice.

## Résumé interview (its own section)

The four topics stay technical: recorded, scored and reported exactly as before. The résumé
interview is a separate card on the home page (`/resume-interview`, after the same mic check), so
it never mixes with a topic or the study results.

- The student adds a résumé (PDF or text file); Start stays off until they do.
- The interviewer asks up to **three** opening questions, each about one item really on the résumé
  (a project, a job or a technology), named the way the résumé names it.
- After each reply it reacts in one sentence and may ask **up to two follow-ups** on the same item,
  built on what the student just said, before moving on. The student can skip at any point.
- The interviewer style (Friendly, Neutral, Tough) applies.
- **At the end: practice feedback, not a score.**
  - _How you spoke_: pace, filler words, long pauses and "unsure phrases" ("I think", "maybe") over
    all replies, from the same plain rules as the delivery notes in a topic report
    (`resume-delivery.ts`). It can't measure confidence, only phrases that can sound unsure, and the
    page says so.
  - _Your answers_: for each question, what worked and what to add next time, plus one habit to work
    on, written by Claude from the résumé and the replies. No scores, grades or points.
  - If the student chose Record me, Download my video is on the same screen.

How we keep the questions correct:

- Claude returns each question with its **anchor**: the exact résumé words it is about.
  `groundedQuestions` (in `resume-check.ts`) keeps a question only if that anchor is in the résumé
  word for word, the question mentions it, and no item is used twice. If fewer than two pass,
  Claude is asked once more. A question about something not on the résumé is never shown.
- A "Thanks..." or "Great..." opener in front of a question is removed (`withoutOpener`).

Privacy:

- **Read in the browser.** pdf.js pulls the text out of the PDF on the student's device. The file
  is never uploaded.
- **Cleaned before it leaves the device.** `cleanResumeText` (in `@cleartech/shared`) removes the
  name line at the top, emails, phone numbers, links and MUN student numbers, and caps the text at
  8,000 characters. The API runs the same cleaner again.
- **Used, never stored.** `POST /interview-call/resume/questions` returns the opening questions,
  `POST /interview-call/resume/feedback` the end-of-interview feedback.
  `POST /interview-call/resume/reply` transcribes a spoken reply, sends the cleaned résumé and the
  conversation on that item to Claude for a reaction and maybe a follow-up, then deletes the audio
  and AssemblyAI's copy. Nothing is written to the database or the logs, and nothing is graded.
- Same switch as the rest of the call (`INTERVIEW_CALL`), and the same login and consent checks. Up
  to 10 question requests, 60 replies and 10 feedback requests per student per hour.
- If Claude is busy or the résumé can't be read, the interviewer says so and ends the call normally.

This was added after the pilot, so it is not part of the study results.

## Tests

- `apps/api/src/interview-call/*.spec.ts`: switched off means 404 before anything is saved, login
  and consent are needed, students only reach their own answers, the follow-up gets the missed
  points, and the reply audio and the provider copy are deleted even when the request fails.
  `resume.spec.ts` checks the cleaner (name, email, phone, links, length), the prompts, the
  grounding check that drops made-up questions, and the thanks-opener filter.
- `apps/web/e2e/call.spec.ts`: the full call on a laptop and a phone screen, with a fake voice. It
  runs against a second copy of the web app started with `VITE_INTERVIEW_CALL=on`.

## Limits

- It's turn by turn, not a live conversation: there's a short pause while the answer is graded and
  while Alex "thinks" about the reply.
- Browser voices differ. Chrome and Edge on a Mac or Windows usually have natural ones. Others can
  sound robotic.
- Follow-ups add a small Claude and AssemblyAI cost per answer.
- Résumé text from a scanned PDF (a picture of the page) can't be read; the student is told to
  export a text PDF. The name cleaner only catches a plain name on the first line, so a name
  written elsewhere can still reach Claude (it is told not to say it, and nothing is stored).
