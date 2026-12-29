# Decisions about the new look

- **13 Dec 2026. Three looks considered**, by what fills the screen:
  1. *Your days are the land.* Made from the person's own data, so no other app can have it. **Recommended.**
  2. *One big sentence.* Words only, like a page of a diary. Quickest, but little to remember it by.
  3. *The day as one line.* A tangle that becomes your day. Strong for a demo, hard to read every morning.
- **Code, not a photo or AI video.** It changes with the person's days, works offline and sends nothing anywhere.
- **Structure before colour.** The old Today repeats itself, so new colours alone wouldn't fix it.
- **13 Dec 2026. The owner said yes** to the land. Today is built first and shown before the other screens. Pictures of it, with sample data: `docs/design/built/`.
- **The picture isn't saved.** It's drawn again each time Arise opens (a soft one in under half a second, then the sharp one), so there's no extra copy of someone's days to look after.
- **After 22:00 the day is done.** The top says what can wait instead of pushing one more thing.
- **The first thing is never said twice on the first screen.** What needs you, quests, the workout and to-dos become one list (`src/lib/next.ts`); the full cards are still below.
- **Next:** Calendar, Days, Coach and Me in the same way, and a shorter Today under the first screen on phones.

## The land moves (14 December 2026)

- The owner asked where the animations were, and for something to beat suna.health. So the land is now drawn live by the graphics chip (`src/land/scene.ts`, the same heights and colours), not only as a still.
- One big moment: when Arise opens, the ridges of two weeks come up out of the mist, the oldest first, and the yellow dot runs along today to Now. It plays once each time Arise opens.
- Look back, the arrow keys or a drag fly to any of the last 14 days. Each one says what it was. Yellow still only means now, so a past day has no yellow.
- It rests about 12 seconds after the last touch, to save the battery. With less motion on, nothing moves and the view jumps. Where the live land can't run, the still picture stands in.
- Measured on an M4 in Low Power Mode, at 1440 by 900: 11 to 17 ms a picture.

## Calendar, Days, Me and Coach (14 December 2026, overnight)

Each screen opens with one sentence that says how things are, then the thing itself. No boxes: one left edge, thin lines, space. Choices made while the owner slept, so any of them can change:

- **Days** is the same land as Today, standing before any day: drag, arrow keys, tap a ridge, or pick a day in the month below. Days older than two weeks are shown in the two weeks around them. The page stays put and only the day changes.
- **Calendar** says what's next in words. The month reads as text instead of dots on a laptop; something over several days is one bar. Yellow only marks today and now. Arrow keys walk the days.
- **Me** says what was different about this week next to the person's own usual (`src/lib/week-say.ts`), never better or worse. Each number has the last two weeks drawn as a small piece of land.
- **Coach** is a page: the person's question large, the answer as plain text, no bubbles. The line to write on stays at the bottom. Today's quest banner is gone from it, since Today says it.
- **On a phone, Today** puts what needs you, the plan and to-dos before the rest.
- **The System look is unchanged**, and its tests still check the old layout.
- **A sample to look at:** `npm run sample`, then http://localhost:5200. A made-up fortnight, on its own address, with no account, never in a build (`src/sample.ts`).

## Calmer and moving (1.46, December 2026)

- **Settings starts as five names** (`src/settings-tidy.js`): You and the look, Reminders and your plan, Coach and goals, What Arise reads, Account, privacy and backups. One group is open at a time (on a laptop the index beside it picks; on a phone the name opens it), each part in it is folded to its name, and a box finds any setting by its words. A link to a part from elsewhere opens its group and the part.
- **One rule for every screen: show what there is, and keep the rest behind one word, More** (`src/more.js`, `src/styles/more.css`; plain `<details>`, one part open at a time). Asked for by the owner, whose own Today was a dozen empty boxes. Judge a screen with an empty account first (`npm run dev`), then with the made-up fortnight.
- **Today** (`src/today-tidy.js`): on the page are the day, how they feel, what's due, to-dos and pinned trackers, each only with something in it, and one message from Arise at a time (week, brief, people, yesterday, study, in that order; a new one doesn't jump in after one is put away). The rest is by name under More, not listed when empty. A card that gets something comes onto the page by itself, unless they're writing in it. The counts and the Atmosphere menu went: the list is on the page, and Atmosphere is in Settings, Look. The five faces are drawn in the page's own line.
- **Calendar, Days, Me:** an empty day says so once; calendars to filter show once something came from one; blocked notifications are mentioned once there's something to remind of; files, downloads and links wait under More. Me says "connect" once, and its places are a list of names.
- **Row buttons:** a row's Snooze, Drop and delete show when you point at it (on a laptop; always on a phone).
- **An event's extras fold** to their names (Notes, Link and deadline, Repeat, Who's coming, Remind me) and open by themselves when they hold something.
- **Motion answers what you do** (`src/motion.js`, `src/styles/motion.css`): the menu's line slides to the screen; a screen's first sentence rises word by word, once; a sheet grows from where you tapped on a laptop and can be pulled down to close on a phone; a ticked to-do fills, crosses out and the list glides to its new order; the land sinks as you scroll Today and Days (only where the browser can do it by scrolling alone). Curves: `cubic-bezier(0.23, 1, 0.32, 1)` out, a `linear()` spring, `cubic-bezier(0.32, 0.72, 0, 1)` for sheets. Under 450 ms, never from nothing (a press is 0.97, a sheet 0.93).
- **Reading a chart:** pointing at one of Me's small lands puts that day and its value in the line under the number ("Sat 12: 11,650 steps"), with a thin mark in the text colour; it goes back when you leave (`src/ridge-read.js`, the days from the chart's own `data-says`). The numbers above stay the summary for screen readers.
- **Choices side by side** (`.seg`: Month, Week, Day, List; Who owes whom, Groceries): the line under the chosen one slides from the one before, even though the row is drawn again. The Settings index has one marker that slides the same way.
- **Small things:** "/" goes to Settings' find box and Escape clears it. Wrapped words wrap evenly (`text-wrap: balance` on buttons and headings, `pretty` on paragraphs), so an arrow or one word never sits alone on a line. The open Write anything box on Today has its own ground again: a page-wide `#app .panel` rule had outranked it.
- **Still means still:** reduced motion and Less motion turn every one of these off, and nothing in them changes what's on the page. Tests never see them (they need `Element.animate`).

## Fewer things to choose from (1.47, December 2026)

- The owner: "maybe we should delete or merge so many features? ... or shall we put the most in advanced". **Joined and tucked away, nothing removed**, so nobody loses something they set up.
- **Me** lists four places: People and places (people, your world, the map), Goals and trackers, Money, Coach. The joined screens keep their addresses and share one line of names under the title. Check-ins wait behind their name.
- **More on Today** has at most nine names instead of seventeen. What Arise says itself is one name, From Arise, with each card's own title inside.
- **Extras** (AI apps and About me, Do it for me, your website, Study, own database, own storage, files and backups in GitHub, Gemini in a tab) show once Settings, Advanced is on, or when one is in use. The switch is for the device only, so nothing new is synced. The choice of AI stays where it was: people need it to turn the coach on.
- **The System look shows everything**, as before.

## Your list (1.48, December 2026)

- **One list for everything being tracked**, with six areas, because the owner kept track of the same kinds of things in many files and chats.
- **A thing on it is a to-do with an area.** So it syncs, merges, reminds and shows on the Calendar with what was there already, and there's no new kind of data to look after.
- **The date is the big thing on each line**, as days left. Where it stands is one tap away, in the line.
- **Read by rules, not by an AI**, so writing one works offline and nothing leaves the device.
- **Finds are suggestions.** A file never puts anything on the list by itself. A daily file is read from GitHub, not by the Mac helper: it works on a phone, and the helper would need a new install and a new permission.

## A table by a window (1.49, 28 December 2026)

- **The owner said yes** to a painted table for Today, after seeing it as a working sample. They like painted scenes, big type on calm paper and one strong change, and not too many things on a screen.
- **It replaces the land on Today only.** Days keeps the land, the ridge and Look back. The two looks don't share a screen.
- **Blue is the next thing to do** (Today and lists). Yellow still only means now (Calendar and Days), so the two never compete.
- **The day is one list under it:** what needs you, to-dos, today's goals, the workout, today's events, then what's done, each with its time or day on the right. So the full to-do and goals cards moved under More, for changing and deleting. Nothing was removed, and nothing is said twice.
- **Scrolling is the one big change.** The page scrolls as it always does and the picture follows it, so nothing holds the finger back. It settles only after letting go. At first a scroll shorter than a sixth of the way went back to the painting, so someone with a mouse wheel or the arrow keys never reached the list. Now it goes on in the direction it was last moved.
- **What a thing looks like is worked out from its words on the device** (`src/table/objects.ts`), by whole words, in a short list anyone can add to. No AI, nothing sent. No match is a card with its words, which is why any language works.
- **No library.** The picture is drawn by the graphics chip from the app's own code, loaded after the words, so the first screen isn't slower.
- **The paper is the same on every screen** (`#eef0ec`, `#151b21`), a little warmer than the snow it replaces.
- **The first drawing of the sample isn't kept.** Its code is now `src/table/`.
- **The other screens are the paper without the painting.** List, Calendar, Me, Coach, Settings, the sheets and the first-run screens share Today's list: the name on the left, the day or time big on the right, a thin line between two. No scene on them, so they read easily.
- **Ink instead of an accent colour** for buttons and marks, so blue and yellow keep their one meaning each.
- **Said once here too.** The Calendar's sentence leaves out today's to-dos, since Do first and the day list them. The coach's quick questions wait until its AI is on.

## A painting on every page (1.50, 28 December 2026)

- **The owner:** "it only got that cool animation in the front page, the tiny part, not on others". So the line above, "No scene on them, so they read easily", no longer holds for the pages in the menu and Coach. The reading part is still plain paper.
- **One house, not six themes.** The same room, light, brushes and paper as Today. A page's picture says what the page is for: a shelf for the list, the road for the Calendar, a chair for Me, a second cup for the coach, a key for Settings.
- **Real where it can be.** The shelf holds the person's next things, the road has their days, the hills are their hours. Me, Coach and Settings only have the light of the hour, because a picture that seems to say something about a person and doesn't would be worse than none.
- **Days is painted, not a live land.** The land of 1.43 moved in depth and looked like another app next to Today. Now each day is one painted ridge that stands at its distance. Walking back moves them, the marks and the tap on a ridge work as before, and it's one drawing program instead of two.
- **Settings has a small one**, and Coach a smaller one once there are words in the chat. What people come for has to be close.
- **One canvas for all of them**, moved from page to page, so there's never more than one on the graphics chip. A page gets painted in small steps after its words are up.
- **The page itself stays in sight.** Two reviews found the Calendar's month pushed off a laptop's first screen and small phones showing only the picture. So the pictures got shorter with the window, Do first stands beside the month again, and Days doesn't say the same sentences twice.
- **Fewer, rounder hills on a phone.** All fourteen ridges squeezed into a phone stood up like cliffs. It shows about seven, softer, with next to nothing on the far ones.
- **Nothing lies on anything.** On the owner's laptop the blue drawing on Today lay over what comes after the list, because the page made room before the drawing had its size. It makes room after now, and again whenever the words, the list or the window change.
- **Not done:** first run and signing in stay on plain paper. On a wide laptop the list's rows still end before the right edge, as they did, because long lines are hard to follow.
