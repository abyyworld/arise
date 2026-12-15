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
