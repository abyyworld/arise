// Works the land out off the page, so nothing on it ever waits: the grid of heights for the live
// picture (terrain.ts), or the still picture (draw.ts) where the live one can't run.
import { drawLand, type LandInput } from './draw';
import { makeTerrain, type TerrainInput } from './terrain';

type Ask = { id: number; still: LandInput } | { id: number; terrain: TerrainInput };
const here = self as unknown as { onmessage: ((e: MessageEvent<Ask>) => void) | null; postMessage(m: unknown, t: Transferable[]): void };
here.onmessage = ({ data }) => {
  if ('terrain' in data) {
    const made = makeTerrain(data.terrain);
    here.postMessage({ id: data.id, made }, [made.data.buffer]);
  } else {
    const made = drawLand(data.still);
    here.postMessage({ id: data.id, made }, [made.pixels.buffer, made.crest.buffer]);
  }
};
