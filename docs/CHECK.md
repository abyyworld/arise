# Check it yourself

Arise says nobody else can read your data. You don't have to take our word for it: this page says
where to look, what leaves your device, and how to check that the app you use is this code.

## The promise, exactly

With a **recovery code** account (the default), what Arise syncs is encrypted on your device with a
key only your devices have. We can't read it, and neither can Google, who store it.

It is not true for these, and the app says so when you pick them:

- **Email reset** accounts keep a copy of the key in the cloud. Google and we could read that data.
- **The free AI, or an AI service of your own**, reads what the coach sends it.
- **AI apps on the web** (Claude, ChatGPT, Gemini) that you link read what you let them have.
- **On the device itself** the data isn't encrypted by Arise. Someone who can unlock your device and
  open Arise can read it.

## Where the encryption is

| What | File |
| --- | --- |
| Keys, passwords, encrypting and opening | [src/lib/crypto.ts](../src/lib/crypto.ts) |
| Where a device keeps its key (it can be used, never copied out) | [src/lib/keystore.ts](../src/lib/keystore.ts) |
| Making an account, signing in, recovery codes | [src/account.ts](../src/account.ts) |
| What is sent when it syncs | [src/sync.ts](../src/sync.ts) |
| Your life log | [src/life/seal.ts](../src/life/seal.ts), [src/life/cloud.ts](../src/life/cloud.ts) |
| Photos and files | [src/life/files-seal.ts](../src/life/files-seal.ts) |
| Share links | [src/lib/share.ts](../src/lib/share.ts), [src/share.ts](../src/share.ts) |
| What the database accepts (only sealed data, only from its owner) | [firestore.rules](../firestore.rules) |
| The small servers | [worker/](../worker) |

It uses the browser's own encryption (WebCrypto): AES-256-GCM, with PBKDF2 (600,000 rounds) and
HKDF for the keys. The tests are next to each file. `npm test` runs them.

## What leaves your device

Nothing you write, until you turn something on. The
[privacy policy](https://abyyworld.github.io/arise/privacy.html) has the full list. In short:

- **Always:** your device fetches the app from GitHub, which sees your IP address like any website.
- **With an account:** sealed data goes to Google Firebase. It sees your email (unless you made an
  account without one), your IP address, when you sync and about how much. Not what it says.
- **With the AI coach:** your question and what the coach needs to answer it. The private AI is
  encrypted to a checked enclave. The AI log in the app shows what was sent.
- **With a service you link:** your device asks that service directly. On the web, a calendar link
  may go through our small calendar server, which passes it on.
  With an account, calendar links and a GitHub key are kept in it too, sealed on your device like
  the rest, so your other devices have them.

To see it for yourself, open your browser's developer tools, then Network, and use Arise.

## Is the website this code?

The site says which commit it was built from: [version.json](https://abyyworld.github.io/arise/version.json).
This builds that same commit on your computer and compares every file:

```
git clone https://github.com/abyyworld/arise && cd arise
node scripts/check-live.mjs
```

It needs Node 22 or newer. It doesn't cover the browser extension's download and the phone apps'
update packs, which are made from the same commit in a separate step
([deploy.yml](../.github/workflows/deploy.yml)).

## Is the iPhone app this code?

GitHub signs a record of which commit each app file was built from. With the
[GitHub command line](https://cli.github.com) and the Arise.ipa you downloaded:

```
gh attestation verify Arise.ipa --repo abyyworld/arise
```

It fails if even one byte was changed. The same works for Arise.apk and the Mac helper's zip.

## What you can't check from here

- **The next update.** A website can change at any time. The check is true for the version it names,
  so run it again after an update if it matters to you.
- **What runs on our servers.** Their code is here, but you can't prove that the running copy is the
  same. That's why your data is sealed before it reaches them. The private AI is the exception: the
  app checks its enclave before sending anything.
- **An outside audit.** Nobody independent has reviewed the encryption yet.

## The licence

Arise is open source under the [GNU AGPL 3.0](../LICENSE). You can read it, use it, change it and
share it. If you run a changed version for other people, you share its code too.

Found a security problem? Open an issue that says only that you found one, with no details, and we'll
agree on a private way to talk.
