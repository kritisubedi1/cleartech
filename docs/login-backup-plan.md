# Login Backup Plan (if email doesn't work during the pilot)

Normally students log in with their @mun.ca email and a 6-digit code (CT-06). If codes can't be emailed during
a pilot session (email provider down, MUN blocks the messages, codes go to spam, no internet for email), we
don't cancel the session. We switch to facilitator-issued participant codes.

## When to switch

- A participant has waited more than 5 minutes and no code arrived (checked spam too), or
- the API shows "We could not send the email right now", or
- several participants in the same session have the same problem.

## What the facilitator does

1. Give the participant a printed card with a **participant code** from the pre-made list (P01, P02, ...).
   Never use their name or MUN ID as the code.
2. The facilitator logs in on the pilot laptop with their own MUN email (or with a code from the API terminal
   if the facilitator is running the API locally with `MAIL_TRANSPORT=console`).
3. The participant enters their participant code on the start page and does the session as normal.
4. Note in the session log which participant codes were used this way, and why.

## Before each pilot day

- Send a test code to a team member's @mun.ca address and confirm it arrives.
- Print the list of unused participant codes and bring the cards.
- Make sure someone on the team can see the API terminal.

## Notes

- Research data is linked to the participant code either way, so results are the same whichever login was used.
- Facilitator-issued codes are a fallback only. Write down every time it was used so we can mention it in the
  final report.
