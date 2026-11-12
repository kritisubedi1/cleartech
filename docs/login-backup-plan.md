# Login Backup Plan (if email doesn't work during the pilot)

Normally students log in with their @mun.ca email and a 6-digit code (CT-06). If codes can't be emailed during
a pilot session (email provider down, MUN blocks the messages, codes go to spam, no internet for email), we
don't cancel the session. The facilitator reads the code from the API terminal instead.

## When to switch

- A participant has waited more than 5 minutes and no code arrived (checked spam too), or
- the API shows "We could not send the email right now", or
- several participants in the same session have the same problem.

## What the facilitator does

The pilot runs on our own machine with `MAIL_TRANSPORT=smtp`, so codes are emailed to the student. Every login
code is also printed in the API terminal (with the email partly hidden, e.g. `kr****@mun.ca`), so the facilitator
can always read it out. With `MAIL_TRANSPORT=console` the code is only printed there.

## Email setup for the pilot

We send from a team Gmail account with an app password (Google Account, Security, 2-Step Verification, App
passwords). In `.env`:

```
MAIL_TRANSPORT=smtp
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=<team gmail address>
SMTP_PASS=<16-character app password>
MAIL_FROM=ClearTech <team gmail address>
```

Never commit the app password. Tell participants the email may land in Junk.

1. Ask the participant to enter their @mun.ca email on the login page as normal.
2. Find the newest "Login code for ..." line in the API terminal that matches their masked email.
3. Read the 6-digit code to the participant (don't show them the terminal).
4. They log in, accept the consent form and get their participant code automatically.
5. Note in the session log that the code was read out, and why.

If the API itself is down, stop the session and reschedule. Don't collect answers any other way.

## Before each pilot day

- Send a test code to a team member's @mun.ca address and confirm it arrives.
- Make sure someone on the team can see the API terminal.

## Notes

- The participant code is assigned the same way either way, so research data is not affected.
- Reading codes out is a fallback only. Write down every time it was used so we can mention it in the final report.
