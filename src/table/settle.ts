// Where the page goes once it has stopped part of the way between the painting on Today and the
// list: on, the way it was last moved. Pure.

const NUDGE = 24; // less than this from where it rests is a slip of the finger, px
const TURN = 8; // moving back by this much is a change of mind, px
const OVER = 0.16; // coming up the list and a little past its top still means the list

// How far it has been moved in the one direction, over as many steps as it took (down is more
// than 0), and how much of that was the other way since.
export interface Way {
  gone: number;
  back: number;
}
export const NOWHERE: Way = { gone: 0, back: 0 };

export function moved({ gone, back }: Way, by: number): Way {
  if (!by) return { gone, back };
  if (!gone || by > 0 === gone > 0) return { gone: gone + by, back: 0 };
  return Math.abs(back + by) >= TURN ? { gone: back + by, back: 0 } : { gone, back: back + by };
}

// 0 for the painting, `trip` for the list, null to stay. `fromList`: it came up from further down.
export function whereTo(y: number, trip: number, gone: number, fromList = false): number | null {
  if (y <= 1 || y >= trip - 1) return null;
  if (fromList && y > trip * (1 - OVER)) return trip;
  // A slip: at the painting it can stay, there's nothing to put right. The list goes back to its
  // place. Either way the next small step adds to it (`gone`), so small steps get there too.
  if (Math.abs(gone) < NUDGE) {
    if (y <= NUDGE) return null;
    if (y >= trip - NUDGE) return trip;
  }
  return gone < 0 ? 0 : trip;
}
