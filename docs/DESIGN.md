# The new look: your days are the land

Status: one screen drawn as a still, waiting for the owner's yes. Nothing in the app has changed.
Open `docs/design/today.html` on the dev server (`#l=night` for the evening). Stills: `docs/design/stills/`.

## The idea
Your last two weeks are the land you look out on. Each ridge is one day, left to right from morning
to night, higher where more happened. Today is the nearest ridge. The hours still to come are
untouched snow. The light is the light of the hour. Drawn on the device, from the person's own days.

## What's wrong today (measured 13 Dec 2026, a small sample day, 1440x900)
Today is 3,490 px tall: 437 words, 61 buttons, 12 boxes. One to-do appears three times, the greeting twice.

## Rules
1. **One thing at a time.** The headline is the next thing to do, in the person's words. One solid
   button. The rest waits behind "2 more after this".
2. **Say it once.** Needs you, the plan, to-dos, quests and reminders become one list. Nothing is in two places.
3. **No boxes.** Space and one left edge hold things together. No cards, pills, glow or icon decoration.
4. **Yellow means now.** It is used for nothing else.
5. **25 words** on the first screen, without the menu and the hours.
6. **Write anything** is always at the bottom. It's how everything gets in.
7. Nothing under 14 px. Text at least 4.5 to 1 on what's behind it.

## Screens
| Screen | What fills it | What moves in |
|---|---|---|
| Today | The land, the next thing, the day's hours | Needs you, plan, to-dos, quests, quick question, brief |
| Calendar | The week, on plain snow | Events, trackers with dates |
| Days | Walk back through the land: tap a ridge, read that day | Journal, stories, search, places, photos |
| Coach | The conversation, full page | Write it my way, decisions, Do it for me |
| Me | One sentence on how you are, then what it rests on | Sleep, habits, money, people, trackers, goals, Settings |

The land is full size on Today and Days only. Other screens use its colours on a plain page, so they read easily.

## Type, colour, space, movement
- **Geologica**, one family, on the device (OFL). Headline 46 to 88 px, support 19 to 24, text 17, small 14 to 15.
- Day: ink `#10222e`, snow `#f4f8fa`. Night: text `#eef4f8`, ground `#0d1826`. Now: `#ffc42e`.
- Space: 8, 16, 24, 48, 96.
- Press 140 ms, a panel 220 ms, the one big moment 1,100 ms. Only `transform` and `opacity` move.
- The one big moment: finish a thing, and today's ridge rises. With reduced motion on, it changes at once.

## What must stay
Every feature, the privacy, the System look, large text, the keyboard and screen readers. The land is
decoration for a screen reader: a sentence says the same thing.

## States to design
First day with no data (fresh snow, one line saying why), nothing left to do, offline, a failed step, locked.
