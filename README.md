# Arise

Arise is a private app that writes your days down, shows what helps you, and coaches you towards the goals you pick.

[![The app on a phone. It says that Leo owes you 24 pounds. You tap to see it and mark it as paid back. Then you type "maya owes me £15 for the cab today" and it goes to the top of the list.](media/who_owes_you.webp)](media/who_owes_you.mp4)

*The real app with made-up people. You type it like a text and it remembers. [Watch it with sound](media/who_owes_you.mp4).*

## Try it

**[Open Arise](https://abyyworld.github.io/arise/)** in any browser. It's free and works straight away, without an account. To keep it like an app:

- **iPhone or iPad:** in Safari, tap **Share**, then **Add to Home Screen**.
- **Android:** in Chrome, tap **⋮**, then **Install app**.
- **Laptop:** in Chrome or Edge, click the install icon in the address bar.

To look around with a made-up person's fortnight, run it on your computer. You need Node 22 or newer:

```sh
git clone https://github.com/abyyworld/arise
cd arise
npm ci
npm run sample
```

Then open http://localhost:5200. Nobody can sign in there, so nothing syncs. For an empty Arise to work on, use `npm run dev` and open http://localhost:5173.

## What works

- **Your days, written down:** check-ins, notes, voice notes, photos and files, and a search over all of it.
- **Your list:** applications, events, research and more in one place, with reminders before each date.
- **Your plan:** a calendar, to-dos, reminders, goals, and a home workout plan if you want one.
- **Your history:** bring in files from Google, Spotify, Netflix, Apple Health, WhatsApp and more. They're read on your device.
- **A coach:** it can run on your own computer, in a sealed private AI (5 free questions a day), or with an AI service you pick.
- **Every device:** it works offline, syncs with an account, and updates itself.

### The iPhone app

It also reads Apple Health, places and your calendar, if you turn them on. You install it from a Mac or Windows PC, signed with your own Apple ID. With a free Apple ID you sign it again every 7 days. [Steps](docs/details.md#the-iphone-app).

## What doesn't yet

- **Android app:** it isn't published yet. The website works on Android.
- **Microsoft accounts and passkeys:** built, but not switched on.
- **Google accounts:** Google hasn't checked Arise yet, so it shows a warning first, and only 100 people can link one.
- **Email for AI apps on the web:** built, but its server isn't updated yet.
- **Outside review:** nobody independent has reviewed the encryption.

## Privacy

What you sync is encrypted on your device first, and the database refuses anything that isn't. With the default account, nobody else can read it, including the people who run Arise.

These choices are less private, and all are off unless you pick them:

- **Email reset**, an easier way back into your account: Google and the people who run Arise could read your data.
- **The free AI, your own AI service, or Gemini in your browser:** they read what the coach sends.
- **AI apps on the web** that you connect: they read what you share with each.
- **Your own Turso database:** the copy there isn't encrypted by Arise.
- **Sharing or publishing:** anyone with a share link can read that page, and a website you publish is public.

Arise doesn't encrypt the copy on your own device, so lock your phone and laptop.

[Check it yourself](docs/CHECK.md) · [Privacy policy](https://abyyworld.github.io/arise/privacy.html)

## More

- [The full guide](docs/details.md): every feature, step by step, and credits
- [Setup for whoever runs it, and what's next](docs/LAUNCH.md)
- [Found a problem?](docs/details.md#found-a-problem)

## Licence

[GNU AGPL 3.0](LICENSE). You can use it, read it, change it and share it. If you share a changed version, or run one for other people, you share its code too.
