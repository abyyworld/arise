// Works the flat picture of the land out off the page, so nothing on it ever waits.
import { drawLand, type LandInput } from './draw';

const here = self as unknown as { onmessage: ((e: MessageEvent<LandInput>) => void) | null; postMessage(m: unknown, t: Transferable[]): void };
here.onmessage = ({ data }) => {
  const made = drawLand(data);
  here.postMessage(made, [made.pixels.buffer, made.crest.buffer]);
};
