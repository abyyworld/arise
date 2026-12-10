// Put on the task's tab by the extension, only while a Do it for me task runs and only on the
// task's own site (lib/doit-run.ts). It reads the page and does one step when the extension asks
// (lib/doit-page.ts). It takes orders only from the extension itself, never from the page.

import { api } from './api';
import { DOIT_NS, cleanStep } from './lib/doit';
import { act, look, peek } from './lib/doit-page';

const g = globalThis as { __ariseDoit?: boolean };
if (!g.__ariseDoit) {
  g.__ariseDoit = true;
  api.runtime.onMessage.addListener((msg, sender, respond) => {
    // Only the extension's background: it has no tab.
    if (sender.id !== api.runtime.id || sender.tab) return;
    const m = msg as { ns?: string; t?: string; id?: unknown; step?: unknown; site?: unknown; sure?: unknown };
    if (!m || m.ns !== DOIT_NS) return;
    const id = typeof m.id === 'string' ? m.id : '';
    const site = typeof m.site === 'string' ? m.site : '';
    try {
      if (m.t === 'look') respond(look(document, id));
      else {
        const step = cleanStep(m.step);
        if (!step) respond({ ok: false, error: 'bad' });
        else if (m.t === 'peek') respond(peek(document, id, step, site));
        else if (m.t === 'act') respond(act(document, id, step, site, typeof m.sure === 'string' ? m.sure : undefined));
        else respond({ ok: false, error: 'bad' });
      }
    } catch {
      respond({ ok: false, error: 'page' });
    }
  });
}
