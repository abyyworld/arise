// Draws the land off the page, so nothing on it ever waits (land.ts asks, draw.ts draws).
import { drawLand, type LandInput } from './draw';

const here = self as unknown as { onmessage: ((e: MessageEvent<{ id: number; input: LandInput }>) => void) | null; postMessage(m: unknown, t: Transferable[]): void };
here.onmessage = ({ data }) => {
  const land = drawLand(data.input);
  here.postMessage({ id: data.id, land }, [land.pixels.buffer, land.crest.buffer]);
};
