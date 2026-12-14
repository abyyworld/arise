# Deadlines and calendar reminders: notes for the changelog

For the next "What's new". Everything is worked out on the device, with no AI, and nothing new goes to any server.

## What people will notice

- **Deadlines.** Give any event something to do by a day: apply, pay, cancel, reply or something else. Arise reminds you 7, 3 and 1 days before, on the morning of the day, and 2 hours before when it has a time, until you say it's done.
- **Deadlines from your other calendars too.** An event that says "deadline", "apply by", "due" or "closes" counts. Tap Done and it's done on all your devices. Your other calendar isn't changed.
- **Where it stands.** Mark an event Not sure yet, Applied, Going or Not going, and keep its link with it.
- **Reminders for Google, Outlook and calendars by link.** 30 minutes before, or the evening before for a whole day. Change it or turn it off in Settings, Your plan and next steps.
- **Quiet hours for every reminder.** On from the start (22:00 to 08:00). One switch in the same place. A reminder that would come at night comes in the morning, or the evening before if morning is too late. A to-do still comes at the time the person picked.
- **Buttons on reminders.** Done, In an hour, Tomorrow, without looking for it in Arise.
- **Apply to everything, cancel later.** Two things at once is only a small note when one can still be cancelled, and says until when.

## Good to know

- After the update, calendars by link are read again by themselves the next time they refresh. Google and Outlook events read before the update show a deadline from their title straight away, and one from their notes only once the event changes there.
- On the web, reminders come while Arise is open, and with it closed through the browser extension.
- "Going" (CONFIRMED) is not read from other apps' files, because they write it on every event.
- In a calendar feed you write yourself, start the title with DEADLINE for something to do by that day. A title like "PAPER X" is only an event. APPLIED, GOING, NOT GOING, WATCH, MAYBE and PICK, first in the title or the notes, set where it stands.
- "MUST." or "You are in." at the start of an event's notes, or "(APPROVED)" in its title, means Going. On something to apply for, MUST only means do it, so it still reminds. "VISA." means Not sure yet. `X-ARISE-STATUS` (going, applied, maybe, no) in a calendar file says it outright.
- An event with a status and a time reminds the evening before too, so there's time to plan getting there. Three or more at once come as one message.
- A `.ics` file in a GitHub repository is read through GitHub's API with the key from Accounts (Contents: Read-only), every hour while Arise is open.
- The browser extension gets the next 7 days (it got 3), with deadlines and linked calendars. It needs no update. What it shows isn't shown again by an open tab.

