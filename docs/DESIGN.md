# The look: every page is a painting in the same house

Each page begins with a painting that its own words stand on (1.50): Today is a table by a window,
the others are places in and around the same room. All of them are painted by the same hand, in the
light of the real hour, and the paint lifts off into calm paper as you scroll. What you use the page
for is on the paper.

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

## The other pages' paintings
| Page | The picture | What in it is real |
|---|---|---|
| Your list | A shelf on the wall | The next things on the list, looking like what they are. The next one is in blue, what waits for someone else is painted |
| Calendar | The road out of the window | A house for each of the next seven days with something on. The one in yellow is now |
| Days | The last two weeks as hills | Every ridge is a day, higher and warmer where more happened. Hours still to come are only drawn |
| Me | Your chair, the lamp and the plant | The light, and the lamp in the evening |
| Coach | The table with two cups, an empty chair across from you | The same |
| Settings | A key, a bag and an umbrella on their pegs, and a hat on a laptop | The same. A small one, so the settings are close |

1. **The page comes first.** The picture stands behind the page's own title, never above it, and the first real thing under it shows without scrolling on a phone and a laptop. A shorter window gets a shorter picture and smaller words, so no words lie on a hill, a floor or a cloth.
2. **The words are there before the picture.** It's painted once they're on the page, and never holds back a tap.
3. **One move.** Scrolling takes the paint off, then the drawing. Nothing else moves, and nothing is drawn at rest. It always ends on clean paper: a short page makes the whole trip in the scrolling it has, and one with next to none keeps its painting.
4. **Once.** The paint goes on the first time a page is opened. After that it's there, also when the page is drawn again.
5. **The words stay easy to read**, 4.5 to 1 at every hour. When it's night in the picture and the page is light, the paint waits until the words have scrolled away.
6. **Blue and yellow keep their one meaning**, so nothing else in a picture is given them on purpose: no yellow cards, no yellow coat on a peg.
7. **Soft under the bar.** On a laptop, what scrolls up under the menu fades out (`#tabs::after` in `first.css`), so no title is cut through its letters.
8. **One picture at a time** on the graphics chip, given back when a page without one opens.

To add one: the top of `src/table/scene.ts` says how.

## The paper (under every picture, and every other screen)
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
- On the other pages a flat picture too (`src/table/flat.ts`; Days draws its land with `src/land/draw.ts`).
- A phone on its side or a very short window: no picture, only the words and what's under them.
- The System look has none of this.

# The land (Days)

## The idea
Your last two weeks are the land you look out on. Each ridge is one day, left to right from morning
to night, higher where more happened. Today is the nearest ridge. The hours still to come are
only drawn in pencil, and the one in yellow stands at now. The light is the light of the hour. Drawn
on the device, from the person's own days. Since 1.50 it's painted in the same hand as the other pages
(`src/land/ridges.ts`): fields in warm colours where the hours were full and green where they were quiet, a
house at the busiest hour. The snow of 1.43 is only left where a device can't paint. Its first still is
`docs/design/today.html`, with `docs/design/stills/`.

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
| Your list | The shelf, then every thing being tracked | Applications, posts, events, trials |
| Calendar | The road, what's next, then the month | Events, trackers with dates |
| Days | Walk back through the land: tap a ridge, read that day | Journal, stories, search, places, photos |
| Coach | The conversation, full page | Write it my way, decisions, Do it for me |
| Me | One sentence on how you are, then what it rests on | Sleep, habits, money, people, trackers, goals, Settings |

Every page in the menu, and Coach, begins with its painting. What opens from them (Money, People, Connect, sheets, signing in) is plain paper, so it reads easily.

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
