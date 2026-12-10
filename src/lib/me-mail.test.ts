// Mail for an AI app on the web (lib/me-mail.ts): what of an email goes, what stays out, and the
// pack that carries it in sealed parts.

import { describe, expect, it } from 'vitest';
import * as MM from './me-mail';
import { aboutTopic } from './me';
import { filesKey, joinParts, openPart, partCount, PART_BYTES, sealPart } from './me-files';
import { gmailEvent } from '../connect/google';
import { outlookEvent, teamsEvent } from '../connect/microsoft';

const NOW = Date.UTC(2026, 11, 10, 12);
const DAY = 86_400_000;

const gmail = (id: string, at: number, from: string, subject: string, snippet = '', labels = ['INBOX', 'IMPORTANT', 'UNREAD']) =>
  gmailEvent({ id, internalDate: String(at), labelIds: labels, snippet, payload: { headers: [{ name: 'From', value: from }, { name: 'Subject', value: subject }] } })!;

const item = (at: number, from: string, subject: string, extra: Partial<MM.MeMailItem> = {}): MM.MeMailItem => ({ at, from, subject, account: 'Gmail (sam@example.com)', ...extra });
const chat = (at: number, from: string, text: string, chatName = 'Robotics group'): MM.MeChatItem => ({ at, from, chat: chatName, text, account: 'Teams' });

describe('mail an AI app on the web may read', () => {
  it('takes who wrote, the subject, the date, the preview and the account of a Gmail email, never more', () => {
    const e = gmail('abc123', NOW - DAY, '"Jane Doe" <jane@example.com>', 'Lab report due', 'Hi Sam, the report is due Friday &amp; please');
    const m = MM.mailItemOf(e, { gmail: 'sam@example.com' })!;
    expect(m).toEqual({ at: NOW - DAY, from: '"Jane Doe" <jane@example.com>', subject: 'Lab report due', preview: 'Hi Sam, the report is due Friday & please', account: 'Gmail (sam@example.com)', unread: true, labels: 'Inbox, Important, Unread' });
    // Without the account's address, just the app.
    expect(MM.mailItemOf(e)!.account).toBe('Gmail');
  });

  it('marks what they sent, with who it went to, from Outlook', () => {
    const e = outlookEvent(
      { id: 'm1', sentDateTime: new Date(NOW - 2 * DAY).toISOString(), subject: 'Re: timetable', toRecipients: [{ emailAddress: { name: 'Tutor', address: 'tutor@school.ac.uk' } }], bodyPreview: 'Thanks, see you Monday', from: { emailAddress: { name: 'Sam', address: 'sam@school.ac.uk' } } },
      'sentitems',
    )!;
    const m = MM.mailItemOf(e, { outlook: 'sam@school.ac.uk' })!;
    expect(m).toMatchObject({ from: 'me', to: 'tutor@school.ac.uk', subject: 'Re: timetable', preview: 'Thanks, see you Monday', account: 'Outlook (sam@school.ac.uk)', sent: true });
  });

  it('takes Teams messages apart from mail, and nothing else from the life log', () => {
    const t = teamsEvent({ id: '1', messageType: 'message', createdDateTime: new Date(NOW).toISOString(), from: { user: { id: 'u2', displayName: 'Alex' } }, body: { contentType: 'html', content: '<p>Meeting at <b>3</b>?</p>' } }, 'Robotics group', 'u1')!;
    expect(MM.mailItemOf(t)).toBeNull();
    expect(MM.chatItemOf(t, { teams: 'sam@school.ac.uk' })).toEqual({ at: NOW, from: 'Alex', chat: 'Robotics group', text: 'Meeting at 3?', account: 'Teams (sam@school.ac.uk)' });
    const note = { id: 'manual:1', source: 'manual', kind: 'note', at: NOW, title: 'A note', detail: 'x' };
    expect(MM.mailItemOf(note)).toBeNull();
    expect(MM.chatItemOf(note)).toBeNull();
    expect(MM.mailItemOf({ id: 'whatsapp:1', source: 'whatsapp', kind: 'message', at: NOW, title: 'Chat with Jo' })).toBeNull();
  });

  it('keeps the days picked, the newest first, and leaves out the senders, labels or accounts picked', () => {
    const src = {
      mail: [
        item(NOW - 40 * DAY, 'Old <old@example.com>', 'Too old for 30 days'),
        item(NOW - 2 * DAY, 'Shop <deals@shop.com>', 'Sale', { labels: 'Promotions' }),
        item(NOW - DAY, 'Jane <jane@example.com>', 'Lab report'),
        item(NOW - 3 * DAY, 'Uni <news@uni.ac.uk>', 'Newsletter', { account: 'Outlook (sam@uni.ac.uk)' }),
      ],
      teams: [chat(NOW - DAY, 'Alex', 'Meeting at 3?')],
    };
    const p = MM.packMail(src, { ...MM.MAIL_DEFAULT, skip: ['promotions', 'outlook'] }, NOW);
    expect(p.mail.map((m) => m.subject)).toEqual(['Lab report']);
    expect(p.teams).toEqual([]); // Teams has its own tick
    const all = MM.packMail(src, { days: 90, skip: [], health: false, teams: true }, NOW);
    expect(all.mail.map((m) => m.subject)).toEqual(['Lab report', 'Sale', 'Newsletter', 'Too old for 30 days']);
    expect(all.teams.map((c) => c.text)).toEqual(['Meeting at 3?']);
    expect(MM.accountsIn(all)).toEqual(['Gmail (sam@example.com)', 'Outlook (sam@uni.ac.uk)', 'Teams']);
  });

  it('leaves out health mail unless they tick it, and always when their rules say never about health', () => {
    const src = {
      mail: [
        item(NOW - DAY, 'NHS App <noreply@nhs.net>', 'Your appointment is confirmed'),
        item(NOW - DAY, 'Riverside Medical Centre <reception@riverside.example>', 'Repeat request'),
        item(NOW - DAY, 'Boots <hello@boots.com>', 'Your order'),
        item(NOW - DAY, 'Jane <jane@example.com>', 'Lab report'),
        item(NOW - DAY, 'me', 'Sick note', { sent: true, to: 'gp@surgery.nhs.uk' }),
      ],
      teams: [],
    };
    expect(MM.packMail(src, MM.MAIL_DEFAULT, NOW).mail.map((m) => m.subject)).toEqual(['Lab report']);
    expect(MM.packMail(src, { ...MM.MAIL_DEFAULT, health: true }, NOW).mail).toHaveLength(5);
    // Their rule wins over the tick, and holds back words about health anywhere.
    const off = (t: string) => aboutTopic(t, ['health']);
    expect(MM.packMail(src, { ...MM.MAIL_DEFAULT, health: true }, NOW, off, true).mail.map((m) => m.subject)).toEqual(['Lab report']);
    expect(MM.healthSender('Jane <jane@example.com>')).toBe(false);
    expect(MM.healthSender('Dr Patel, GP <x@example.com>')).toBe(true);
  });

  it('holds back mail about money when their rules say never about money', () => {
    const src = { mail: [item(NOW - DAY, 'Bank <alerts@bank.example>', 'Your statement'), item(NOW - DAY, 'Jo', 'Coffee?', { preview: 'I owe you £5' }), item(NOW - DAY, 'Jo', 'Lunch?')], teams: [] };
    const off = (t: string) => aboutTopic(t, ['money']);
    expect(MM.packMail(src, MM.MAIL_DEFAULT, NOW, off).mail.map((m) => m.subject)).toEqual(['Lunch?']);
  });

  it('drops the oldest until the pack fits', () => {
    const big = 'x'.repeat(MM.PREVIEW_MAX);
    const mail = Array.from({ length: MM.MAIL_MAX }, (_, i) => item(NOW - i * 60_000, `Sender ${i} <s${i}@example.com>`, `Subject ${i} ${'y'.repeat(150)}`, { preview: big, to: 'z'.repeat(250), labels: 'l'.repeat(250) }));
    const p = MM.packMail({ mail, teams: [] }, MM.MAIL_DEFAULT, NOW);
    expect(MM.bytesOf(p).length).toBeLessThanOrEqual(MM.PACK_MAX);
    expect(p.mail.length).toBeLessThan(MM.MAIL_MAX);
    expect(p.mail[0].subject).toContain('Subject 0 '); // the newest stay
  });

  it('checks what was picked, as it comes from storage', () => {
    expect(MM.cleanMailPick(null)).toBeUndefined();
    expect(MM.cleanMailPick({ days: 7, skip: ['  NHS.net ', 'a', 'nhs.net', 5], health: 'yes', teams: true })).toEqual({ days: 30, skip: ['nhs.net'], health: false, teams: true });
    expect(MM.cleanMailPick({ days: 90 })!.days).toBe(90);
    expect(MM.skipList('Promotions, jane@example.com;\nOutlook')).toEqual(['promotions', 'jane@example.com', 'outlook']);
    expect(MM.cleanMailPick({ skip: Array.from({ length: 50 }, (_, i) => `word${i}`) })!.skip).toHaveLength(MM.SKIP_MAX);
  });

  it('carries the pack in sealed parts that only the web page opens, and reads it back', async () => {
    const mail = Array.from({ length: 400 }, (_, i) => item(NOW - i * 3_600_000, `Person ${i} <p${i}@example.com>`, `Subject number ${i}`, { preview: `Preview text ${i} ${'words '.repeat(20)}`.trim() }));
    const pack = MM.packMail({ mail, teams: [chat(NOW, 'Alex', 'Hi')] }, { ...MM.MAIL_DEFAULT, teams: true }, NOW);
    const bytes = await MM.packBytes(pack);
    expect(bytes.length).toBeLessThan(MM.bytesOf(pack).length / 3); // gzipped
    const webId = 'w'.repeat(22);
    const webKey = 'k'.repeat(43);
    const key = await filesKey(webId, webKey);
    const n = partCount(bytes.length);
    const sealed = [];
    for (let i = 0; i < n; i++) sealed.push(await sealPart(key, webId, MM.MAIL_ID, 'v1v1v1v1', i, n, bytes.subarray(i * PART_BYTES, (i + 1) * PART_BYTES)));
    const opened = [];
    for (let i = 0; i < n; i++) opened.push(await openPart(key, webId, MM.MAIL_ID, 'v1v1v1v1', i, n, sealed[i]));
    expect(await MM.readPack(joinParts(opened))).toEqual(pack);
    // A part of a file doesn't open as a part of the mail.
    await expect(openPart(key, webId, 'f'.repeat(22), 'v1v1v1v1', 0, n, sealed[0])).rejects.toThrow();
    expect(await MM.readPack(new Uint8Array([1, 2, 3]))).toBeNull();
  });

  it("checks the page's note of the pack", () => {
    expect(MM.cleanMailRef({ v: 'v1v1v1v1', n: 1, size: 100, days: 90, count: 3, accounts: ['Gmail', 5], chats: 2 })).toEqual({ v: 'v1v1v1v1', n: 1, size: 100, days: 90, count: 3, accounts: ['Gmail'], chats: 2 });
    expect(MM.cleanMailRef({ v: 'v1v1v1v1', n: 2, size: 100, days: 30, count: 3, accounts: [] })).toBeUndefined(); // parts don't match the size
    expect(MM.cleanMailRef({ v: 'bad id!', n: 1, size: 100 })).toBeUndefined();
    expect(MM.cleanMailRef({ v: 'v1v1v1v1', n: 1, size: 100 })).not.toHaveProperty('chats');
  });
});
