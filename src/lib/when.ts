// A day and a time in plain words ("by Friday", "12 Jan 2027 at 5pm"), found on the device with no AI.

const pad = (n: number) => String(n).padStart(2, '0');
export const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const plus = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const WD = '(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(?:day|nesday|sday|urday|rsday)?';
// A whole month's name, short or in full: "maya 15" and "marcus 20" are people, not dates.
const MON = '(jan(?:uary)?|feb(?:r?uary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

interface Found {
  day?: string;
  time?: string;
  rest: string;
}

// Finds a day and a time in the words and takes them out.
export function findWhen(text: string, now = new Date()): Found {
  let rest = ` ${text} `;
  let day: string | undefined;
  let time: string | undefined;
  const take = (re: RegExp, fn: (m: RegExpExecArray) => boolean) => {
    const m = re.exec(rest);
    if (m && fn(m)) rest = rest.slice(0, m.index) + ' ' + rest.slice(m.index + m[0].length);
  };
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  take(/\s(?:by |on |for )?(\d{4})-(\d{2})-(\d{2})(?=[\s,.!]|$)/i, (m) => ((day = `${m[1]}-${m[2]}-${m[3]}`), true));
  if (!day) take(/\s(?:by |on |for )?(the )?day after tomorrow(?=[\s,.!]|$)/i, () => ((day = keyOf(plus(today, 2))), true));
  if (!day) take(/\s(?:by |for )?(today|tonight|this evening|this morning|this afternoon)(?=[\s,.!]|$)/i, () => ((day = keyOf(today)), true));
  if (!day) take(/\s(?:by |for )?(tomorrow|tmrw|tmr)(?=[\s,.!]|$)/i, () => ((day = keyOf(plus(today, 1))), true));
  if (!day)
    take(new RegExp(`\\s(?:by |on |this |next |for )?${WD}(?=[\\s,.!]|$)`, 'i'), (m) => {
      const want = WEEKDAYS.findIndex((w) => w.startsWith(m[1].toLowerCase().slice(0, 3)));
      if (want < 0) return false;
      // The next one to come ("on Friday" on a Friday: a week today).
      day = keyOf(plus(today, (want - today.getDay() + 7) % 7 || 7));
      return true;
    });
  if (!day)
    take(new RegExp(`\\s(?:by |on |for )?(?:(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${MON}|${MON} (\\d{1,2})(?:st|nd|rd|th)?)(?:,? (20\\d\\d))?(?=[\\s,.!]|$)`, 'i'), (m) => {
      const d = Number(m[1] || m[4]);
      const mon = MONTHS.indexOf((m[2] || m[3]).toLowerCase().slice(0, 3));
      if (mon < 0 || d < 1 || d > 31) return false;
      let when = new Date(m[5] ? Number(m[5]) : today.getFullYear(), mon, d);
      if (when.getMonth() !== mon) return false;
      if (when < today && !m[5]) when = new Date(today.getFullYear() + 1, mon, d);
      day = keyOf(when);
      return true;
    });
  if (!day) take(/\s(?:by |for )?next week(?=[\s,.!]|$)/i, () => ((day = keyOf(plus(today, ((8 - today.getDay()) % 7) || 7))), true));

  // 17:30, or 5.30 only after "at" (12.50 on its own is money).
  take(/\s(?:(?:at |@ ?|by )?(\d{1,2}):|(?:at |@ ?)(\d{1,2})\.)(\d{2})\s?(am|pm)?(?=[\s,.!]|$)/i, (m) => {
    let h = Number(m[1] ?? m[2]);
    const min = Number(m[3]);
    if (m[4]) h = (h % 12) + (/pm/i.test(m[4]) ? 12 : 0);
    if (h > 23 || min > 59) return false;
    time = `${pad(h)}:${pad(min)}`;
    return true;
  });
  if (!time)
    take(/\s(?:at |@ ?|by )?(\d{1,2})\s?(am|pm)(?=[\s,.!]|$)/i, (m) => {
      const h = (Number(m[1]) % 12) + (/pm/i.test(m[2]) ? 12 : 0);
      if (Number(m[1]) > 12) return false;
      time = `${pad(h)}:00`;
      return true;
    });
  if (!time)
    take(/\sat (\d{1,2})(?=[\s,.!]|$)/i, (m) => {
      let h = Number(m[1]);
      if (h > 23) return false;
      if (h >= 1 && h <= 7) h += 12; // "at 5": in the afternoon
      time = `${pad(h)}:00`;
      return true;
    });
  if (time && !day) {
    // A time with no day: today, or tomorrow if it's already gone.
    const [h, m] = time.split(':').map(Number);
    const at = new Date(today.getFullYear(), today.getMonth(), today.getDate(), h, m);
    day = keyOf(at.getTime() < now.getTime() ? plus(today, 1) : today);
  }
  return { day, time, rest: rest.replace(/\s+/g, ' ').trim() };
}
