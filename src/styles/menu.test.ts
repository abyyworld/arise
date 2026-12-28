// The menu stays fixed: at the foot of a phone, at the top of a laptop. A rule that gives it another
// position puts it at the top of the page, under an iPhone's clock, where nothing can be tapped.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = join(process.cwd(), 'src/styles');

describe('the menu', () => {
  it('is never given another position than fixed', () => {
    const found: string[] = [];
    for (const f of readdirSync(DIR).filter((n) => n.endsWith('.css'))) {
      const css = readFileSync(join(DIR, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const position = /(?:^|;)\s*position:\s*([\w-]+)/.exec(body)?.[1];
        if (position && sel.split(',').some((s) => /#tabs$/.test(s.trim()))) found.push(`${f}: ${position}`);
      }
    }
    expect(found).toEqual(['app.css: fixed']);
  });
});
