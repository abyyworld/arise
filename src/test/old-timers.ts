// For tests that start the whole app again in one page: the last app's waiting timers go with it.
// Otherwise a redraw it still had waiting (the life log's, 250 ms after a change; Meals', 3 s after
// the start) would draw its own data into the next test's page. Arise itself runs once in a page.

const waiting = new Set<ReturnType<typeof setTimeout>>();
const later = globalThis.setTimeout;
globalThis.setTimeout = ((fn: (...a: unknown[]) => void, ms?: number, ...args: unknown[]) => {
  const id = later(() => {
    waiting.delete(id);
    fn(...args);
  }, ms);
  waiting.add(id);
  return id;
}) as typeof setTimeout;

export function dropTimers() {
  for (const id of waiting) clearTimeout(id);
  waiting.clear();
}
