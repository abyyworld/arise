# The look: Today is a table by a window, your days are the land

Two pictures, each on one screen: the table on Today (1.49) and the land on Days (1.43). Every other
screen is calm paper. The first still of the land is `docs/design/today.html`, with `docs/design/stills/`.

# The table (Today)

## The idea
A painting of a table by a window, at the real hour. What's done today is painted. What's left is a
pencil drawing. The next thing is drawn in blue, and Done paints it in. Scroll, and the paint lifts
off: the same title, the same button and the same blue drawing are now the top of a list on paper.

## Rules
1. **Blue is the next thing to do.** On Today and in lists, and nothing else. **Yellow is now**, on the Calendar and Days.
2. **One title, one button.** Later, and how many more there are, stand beside it as words.
3. **The day is one list,** in the order to do it, with its time or day big on the right. What's in it isn't said again under it.
4. **A thing looks like what it is** (a parcel, plants, a phone). If the words don't say, it's a card with the words on it. Never a guess that could be wrong. Nothing covers the words on another's card: a phone's table seats three, and the next thing is never behind another.
5. **The words stay easy to read.** At least 4.5 to 1 on what's behind them, at every hour.
6. **The page follows the finger.** It only settles to the top or to the list once the finger is off and the page has stopped. It goes the way it was last moved, so one small step down is enough and small steps are never undone (`src/table/settle.ts`).
7. **Nothing is drawn at rest.** What the picture used goes back to the device when Today closes.

## Colours and type
- Paper `#eef0ec` by day and `#151b21` at night, by the person's light or dark setting. Ink `#10222e` and `#f1f0e7`.
- Next: `#1c39e0` on light, `#a3b3ff` on dark. Now: `#ffc42e`.
- Buttons and marks are ink. There's no other accent colour: only blue, yellow, red for deleting, and each calendar's own colour.
- The light in the painting is always the hour's, whatever the setting is.
- Geologica, 780 for the title and the times, slanted for what's said beside them.

## The paper (every other screen)
List, Calendar, Me, Coach, Settings, what opens over them, the sheets, the first-run screens and signing in are
made of the same few parts. The sizes are tokens at the top of `src/styles/first.css`, the parts at the top of
`src/styles/pages.css`. Use them before writing a new rule.

| Part | How it looks | Token |
|---|---|---|
| A screen's name | Very big, 780 | `--t-title` |
| A sentence as the title | Big, 780 | `--t-say` |
| What's said beside it, and a part's name | Slanted. A part's name stands over a line of ink | `--t-aside`, `--slant`, `--rule` |
| A thing in a list | Its name in bold, small words under it, a thin line to the next | `--t-name`, `--t-small` |
| Its day or time | On the right, big and heavy | `--t-day` |
| The one button | Solid ink, 54 px high. Every other choice is underlined words | `--t-act` |
| Something to write in | A line of ink, never a box | `--rule` |
| Choices in a row | Words, a thick line under the chosen one | |

- One left edge (`--edge`) for everything, the menu too. No boxes, cards, pills or icons as decoration.
- At least 44 px to press. The menu on a phone stands on a line of ink with a thick mark over the screen you're on, clear of the phone's own bar.
- What helps with the odd job (Add from a file) stands after the list, not before it.

## When it can't be painted
- Less motion: the finished painting, still, with the list under it. Nothing moves.
- No graphics chip: a simple flat picture (`src/table/plain.ts`), same words, same list.
- A phone on its side: no picture, only the words and the list.
- The System look has none of this.

# The land (Days)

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
7. Nothing under 14 px (13 on a busy week in the Calendar). Text at least 4.5 to 1 on what's behind it.

## Screens
| Screen | What fills it | What moves in |
|---|---|---|
| Today | The table, the next thing, the day as one list | Needs you, plan, to-dos, quests, quick question, brief |
| Calendar | The week, on plain paper | Events, trackers with dates |
| Days | Walk back through the land: tap a ridge, read that day | Journal, stories, search, places, photos |
| Coach | The conversation, full page | Write it my way, decisions, Do it for me |
| Me | One sentence on how you are, then what it rests on | Sleep, habits, money, people, trackers, goals, Settings |

The table is on Today only and the land on Days only. Other screens are plain paper, so they read easily.

## Type, colour, space, movement
- **Geologica**, one family, on the device (OFL). Headline 46 to 88 px, support 19 to 24, text 17, small 14 to 15.
- Paper and ink are the table's (above), so every screen is one paper.
- Space: 8, 16, 24, 48, 96.
- Press 140 ms, a panel 220 ms, the one big moment 1,100 ms. Only `transform` and `opacity` move.
- The one big moment: finish a thing, and it gets its paint. With reduced motion on, it changes at once.

## What must stay
Every feature, the privacy, the System look, large text, the keyboard and screen readers. The land is
decoration for a screen reader: a sentence says the same thing.

## States to design
First day with no data (fresh snow, one line saying why), nothing left to do, offline, a failed step, locked.
