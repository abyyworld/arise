# Arise

> This is the full guide. The [short page](../README.md) says what works and what doesn't yet. Two
> things below read better with these in mind: the Android app isn't published yet, so its download
> link doesn't work, and the things you can choose that let others read some of your data are listed
> on the short page under [Privacy](../README.md#privacy).

A private coach for your whole life, and a private memory of your days. Arise starts with how your life is going (sleep, health, mood, people, work, money, fun and purpose), writes your days for you, asks how you are each day, and shows what goes with your good days. Goals are optional: when you set one, it turns into small daily quests that fit the rest of your life. Its coach looks at everything before it advises, and tells you honestly when a goal is costing you too much. You earn XP, level up and keep a streak as you go. For fitness there's a full home workout plan with sets, reps, a rest timer and how-to videos. It comes in a calm light or dark look, with a background of your choice (Dawn, Sea, Forest or Dusk) and a Less motion switch, or the System look styled after Solo Leveling.

It's private by design: synced data is end-to-end encrypted, and the AI runs in a verified secure enclave or on your own device. Nobody else can read what you put in, including the people who run Arise. (Unless you choose to trade some of that for an easier way back in: see [Privacy](#privacy).)

## Get the app

**[Open Arise](https://abyyworld.github.io/arise/)**: one link for every phone, tablet and computer.

<img src="qr-web-app.svg" alt="QR code that opens Arise" width="160">

On a laptop, scan this with your phone's camera to open it there too.

It works straight away in the browser. Installing it is free, takes a few seconds and needs no app store: you get an icon, it opens full screen like any other app, it works offline, and it [updates itself](#updates).

### iPhone or iPad

1. Open the link in **Safari**.
2. Tap **Share**. On newer iOS, tap **⋯** at the bottom first, then **Share**.
3. Tap **Add to Home Screen**, then **Add**.
4. From now on, open Arise from its new icon. Safari and the icon keep separate data, so stick with the icon.

Want daily notifications? In the app on your Home Screen (iOS 16.4 or later), go to Settings, **Reminders** and turn on **Notifications on this device** (see [Reminders](#reminders)). [The iPhone app](#the-iphone-app) has them too.

### Android

1. Open the link in **Chrome**.
2. Tap **Install** on the banner on the Today screen. No banner? Tap **⋮**, then **Install app** (or **Add to Home screen**).
3. Open Arise from its new icon.

### Laptop or desktop (Windows, Mac, Linux, Chromebook)

- **Chrome or Edge:** open the link and click **Install** on the banner on the Today screen, or the install icon at the right end of the address bar. Arise gets its own window and an icon in the Start menu, Dock or app launcher.
- **Safari on a Mac** (macOS Sonoma or later): open the link, then **File**, **Add to Dock**.
- **Firefox:** on Windows, newer versions show **Add tab to taskbar** at the right end of the address bar. Elsewhere, use it in a tab and bookmark it.

### The iPhone app (optional)

The same app as a real iPhone app, with daily notifications. It can also note Apple Health, motion, your calendar, places (arriving and leaving, or where you are every so many minutes), photos taken (when and where, never the photo) and what your Shortcuts automations send, each only if you turn it on (Settings, **Your life**). It needs a Mac or Windows PC to install: [download Arise.ipa](https://github.com/abyyworld/arise/releases/download/ios-latest/Arise.ipa) and follow [the iPhone app steps](#the-iphone-app). It updates itself too.

### The Android app (optional)

The same app as a real Android app. It can also note your calls, notifications, app use, Health Connect, calendar, text messages, photos taken (when and where, never the photo), Bluetooth and Wi-Fi connections, phone unlocks and where you are (arriving and leaving, or every so many minutes) for your life log, each only if you turn it on (Settings, **Your life · Android**, **Location** and **More from Android**). Apps you pick, and banking, health and password apps to start with, are never read. On your phone, [download Arise.apk](https://github.com/abyyworld/arise/releases/download/android-latest/Arise.apk), open it and tap **Install** (Android asks once to let your browser install apps). It updates itself too.

### The Mac helper (optional)

With Arise open in Chrome or Edge on a Mac, a small signed helper can add your calls, notifications, messages, email (Apple Mail, with Gmail and Outlook in it), calendar, Safari and other browsers' history (Chrome, Edge, Brave, Arc, Vivaldi, Opera, Firefox) and app use to your life log, straight from the apps on the Mac with no account to sign in to, each only if you turn it on (Settings, **Your life: Mac**, which shows the one command to install it; more in [mac-helper/README.md](../mac-helper/README.md)). Apps you pick, and banking, health and password apps to start with, are never read.

### The same history on every device

Everything you do is saved on that device. To have the same history on your laptop and phone, make a free account: Settings, **Account**, **New here? Create an account**, with an email or with no email at all (you get an account code instead), and a password of at least 10 characters. With an email, you also choose what happens if you forget your password: **Recovery code** (most private, the default) or **Email reset** (easier, less private; **Learn more** compares them). Save the recovery code it shows you. Then sign in with it on each device. On iPhone, Safari and the home screen app count as two separate places, so sign in on both, or just use the home screen one.

**Sign out of all devices** (Settings, **Account**, **More**) signs out every device where you're signed in, with your password. Each one signs itself out, and forgets its key, the next time Arise opens there and is online; a device that's off or offline does it when it next connects. You can keep this device signed in, and you can have the devices that sign out remove Arise's data too (your cloud copy stays). If a device was lost or stolen, also change your password: that ends its sign-in on the server too.

## Updates

Arise updates itself on every device: the website, the installed app on a phone or laptop, and the iPhone app. Nobody has to reinstall anything or visit an app store.

- **It checks by itself** when you open Arise, when you come back to it, and every 30 minutes while it's open.
- **It downloads in the background** while you keep using it.
- **It switches over at a safe moment:** when you open or leave the app. Never in the middle of a workout, while you're typing, or while the AI coach is answering.
- **Want it now?** Tap **Update ready · Restart** at the top when it appears. Or go to Settings, **App updates**: it shows which version you have, **Check for updates** looks for a new one, and **Update now** switches to it straight away.
- **Rather be asked?** Turn off **Update by itself** in Settings, **App updates**. It counts for that device only. Nothing is downloaded then: Arise says there's a new version, and you tap **Update** or **No thanks**. A device that isn't updated misses security fixes, and its syncing can stop until it is.
- **After an update**, **What's new** says what changed.

The iPhone app (Arise.ipa) updates itself. If yours is an early one (Settings has no **App updates** section), install the latest Arise.ipa once, the same way as before, and your data stays. Now and then an update needs a newer iPhone app: when it adds a native feature (a new kind of notification, say) or moves to a newer Capacitor. **App updates** then asks you to install the latest Arise.ipa again; until then you keep the version you have. A new Arise.ipa takes up to half an hour longer to build than the website.

**For whoever changes the code:** every push to `main` publishes the new version within a few minutes (see [Working on it together](#working-on-it-together)), and every copy of Arise picks it up as above. To say what changed in **What's new**, bump `version` in `package.json` and add a line to `src/changelog.ts`. The iPhone app only takes an update built for the same native parts as itself: the same minor version of `@capacitor/ios` and of each plugin with iPhone code (see `vite.config.ts`). Changing any of those, or adding such a plugin, means everyone on the iPhone app installs a new Arise.ipa once. Changes inside `ios/` aren't tracked this way, so don't make the web app rely on one until people have the new Arise.ipa.

### What to test (about 10 minutes)

1. **The intro.** Tap **Get started**. Rate a few parts of your life and pick where you want to grow. Then pick a kind of goal (say Learning), write a goal, and pick a couple of quests. On **Your AI coach**, tap **Save and continue**.
2. **The check-in.** Check in on Today (sleep, energy, mood) and see it in today's journal.
3. **Quests.** On Today, tick a quest off and type an amount into one that has one (like 30 min). Check the XP and the streak in **Your progress**.
4. **Goals.** On the Goals tab, tap **Edit**: add a quest from the ideas, a measure (set a target) and a milestone, then **Save**. Tap the measure to log a number, and tap the milestone to mark it done. Make a second goal with **+ New goal**.
5. **The workout plan.** Make a Fitness goal and switch on **Use Arise's home workout plan**. On Today, tap an exercise to check the how-to video and photos, then tap **Start workout**. Change the reps with − and +, tap **Set 1 done** and check the **Rest** bar counts down. Let one rest run out with the app open: you should hear a beep (on iPhone, the ringer switch must be on). Then tap **Finish workout**.
6. **Me.** On the **Me** tab, check **About you**, **Your week**, **Your life**, each goal's quests and measures, and your level and streak at the bottom. With the workout plan, tap **Your training** for the 16-week calendar, your workouts and the chart for an exercise.
7. **An account.** Settings, **Account**, **New here? Create an account**. Try **No email** too, on another browser, and an email account with **Email reset**. You should see your recovery code (and account code), then **Signed in as** and **End-to-end encrypted** (or **Encrypted, with Email reset**). For the Email reset one, sign out, tap **Forgot password?**, **Email me a reset link**, set a new password from the email, and sign in with it.
8. **Sync.** Open the link on a second device. On the intro, tap **Already have an account? Sign in** and sign in. Your workout should be there. Tick a quest or check in on Today on one device and wait about 10 seconds (or switch away from the app). Then tap **Sync now** in Settings on the other device and go back to Today to see it.
9. **The home screen app** (on a phone). Add it to your home screen, open it from the icon and sign in.
10. **The AI coach.** In Settings, **AI coach**: on a laptop with Chrome 148 or later, pick **On this device**. Or pick **Your own AI service**, get a free key at [Google AI Studio](https://aistudio.google.com/apikey), paste it, tap **Save key** and say yes to the privacy question. Then on the **Coach** tab tap **Review my week**, and in a goal's editor tap **Suggest quests**.

### Found a problem?

[Open an issue](https://github.com/abyyworld/arise/issues/new) and say which device and browser you used, what you tapped, what you expected and what happened. A screenshot helps a lot.

### Privacy

Don't take our word for it: [docs/CHECK.md](CHECK.md) shows where the encryption is, what leaves your device, and how to check that the live site is this code.

The full policy is on the website: [Arise privacy policy](https://abyyworld.github.io/arise/privacy.html) (`public/privacy.html`). In short:

- Everything you enter is saved on your device: your life check-in and daily check-ins, workouts, weigh-ins and body measurements, your goals and intro answers, settings, and your AI coach chats.
- With an account, an encrypted copy is kept in the cloud so it can sync. It's encrypted on your device before it leaves, and the database itself refuses anything that isn't encrypted. An email account picks one of two ways back in after a forgotten password, and that decides who else could read it (you can switch in Settings, **Account**, **More**):
  - **Recovery code** (most private, the default, and the only kind for a no-email account): **end-to-end encrypted** with a key that only your devices have. Nobody else can read it: not the people who run Arise, not Google (who host it), and not anyone who asks either of them for it. If you forget your password, your recovery code is the only way back in.
  - **Email reset** (easier): if you forget your password, Firebase emails you a link to set a new one. To make that work, the account keeps a copy of its key in the cloud, which only the signed-in account can fetch. But Google and the people who run Arise could read the data if they chose to. Anyone who can get into your email could also set a new password and read your data. You get a recovery code too. Switching back to Recovery code deletes that copy, but the key stays the same, so it can't undo a copy someone may have taken. The app says so from then on.
- What the server can see: your sign-in email (none at all with a no-email account), when you sync, roughly how much data you have, and when you last chose **Sign out of all devices**. Not what it says, unless you chose Email reset.
- Sharing a goal with a friend (optional, needs an account) makes a page with that goal's progress only: never your journal, chats, other goals, weigh-ins, email or account code. It's end-to-end encrypted with a key that's only in the link, so anyone with the link can read it, and the server can't. Anyone with the link can also see a random ID for your account (Firebase's), so anyone with two of your links can tell they're both yours. **Stop sharing** deletes it for good (see [Sharing a goal with a friend](#sharing-a-goal-with-a-friend)).
- Your password never leaves your device either; the sign-in service only gets a value derived from it. The one exception is an Email reset account after a reset email: the sign-in service then holds the new password itself, so when the usual sign-in fails, the app also sends the password as typed. Once that works, the account is switched back to the derived value. A device where you used a Recovery code account before never does this for it.
- Photos and files you keep with Arise are encrypted on your device before they sync, with keys only your devices have, like your life log. The server sees how many pieces there are and how big, not what they are, their names or which day they belong to. Deleting one deletes it from the cloud and your other devices.
- Search by meaning's model (if you download it) comes from Hugging Face and jsDelivr, which see the download and nothing else. It reads your log on your device, and what it makes stays there.
- Your AI key stays on your device. It's never synced or put in backups.
- The app lock (Settings, **App lock**, off by default) asks for a passcode, or Face ID or Touch ID in the web app, when Arise opens and after time away. It's for that device only, never synced or put in backups, and it keeps only a slow hash of the passcode. It keeps people out of the app; it doesn't encrypt what's saved on the device. Forgot the passcode? You can erase Arise on that device and sign in again to get your data back (without an account, the data on that device is lost).
- The AI coach is private by default: the private AI's requests are encrypted to a verified enclave nobody can read, and the on-device AI and your computer's AI (Ollama or LM Studio, if you set it up) never send anything anywhere. If you pick the free AI, Cloudflare's servers can read what the coach sends while they answer. Only if you pick your own AI service (Claude, ChatGPT, Gemini…) does your profile, life check-in, check-ins, plan, workouts and weigh-ins go to that company, who can read them: when you use a feature, and once a day for the daily message (turn that off in Settings, **Daily System message**). The app asks before it ever does this.
- Notifications on the web app come from a small reminders server that only knows a push address, a time zone, the reminder times, which weekdays have anything due and the last day you finished. Never what a reminder says. Turning them off deletes all of it (see [Reminders](#reminders)).
- Connected apps on the web (off by default, per app, marked **Less private**): to answer Claude, ChatGPT or Gemini on the web, Arise's connector opens that app's link page for a moment, so it and Cloudflare could read what that app gets, and the AI company gets what it reads. The connector keeps only a log of what the app did and the notes it added, sealed so only your Arise can read them, and deletes them once your Arise has them, or after 60 days unused (see [mcp/README.md](../mcp/README.md#claude-chatgpt-and-gemini-on-the-web)).
- You can delete your account and its cloud copy any time: Settings, **Account**, **More**.

## Working on it together

Launch steps and what comes next: [docs/LAUNCH.md](LAUNCH.md).

For collaborators changing the code:

- **Access.** The owner adds you on GitHub under the repo's Settings, **Collaborators**, using your GitHub username.
- **Everything goes live from `main`.** Every push to `main` is checked, built and published to the website within a few minutes (`.github/workflows/deploy.yml`), and every copy of Arise updates itself, the iPhone app included (see [Updates](#updates)). A push that changes the app also builds a new Arise.ipa, for new installs. So make a branch from `main`, open a pull request into `main` (check the base branch, since GitHub may suggest another one), and merge once the **Checks** pass and it's tested.
- **Run it locally.** Needs Node 22 or newer. Run `npm install` once, then `npm run dev` and open the address it prints. `npm test` runs the tests, `npm run typecheck` checks types, and `npm run check` does both plus a production build, the same as CI.
- **Telling people what changed.** For a change worth mentioning, bump `version` in `package.json` and add a short, plain entry at the top of `src/changelog.ts`. Installed apps show it once after they update.
- **Nothing to set up.** The repo is already connected to the Arise Firebase project. Your own AI key goes into the app's Settings, never into the code.
- **Keep the app's text plain and human.** Short sentences, everyday words, and no long dashes in anything a person reads. The AI coach's replies are filtered for long dashes too.

## Your whole life

Arise starts with you, not with a goal. Its tabs: **Today**, **List** (what you're keeping track of), **Calendar**, **Days** (your days, written down), **Me** (everything about you), **Goals**, **Coach** and **Settings**. With the workout plan, **Training** (your workouts, the 16-week calendar, body and exercise charts) opens from your fitness goal.

- **Today.** A painting of a table by a window, in the light of the hour. What you've done today is painted, what's left is a pencil drawing, and the next thing is in blue, with one big button. **Later** puts it off for now. Scroll and it becomes your day as one list: what comes after this, today's events, and what you've done, with its time or day on the right. Tick a thing there, or press its words to change it. All your to-dos and goals for today are also under **More**. Every picture is drawn on your device. With less motion on it stands still, and the System look doesn't have it.
- **Me.** About you: your name, the things Arise knows best about you, what matters most to you and what would make a great next year. Your week: the last 7 days in numbers (sleep, energy, mood, steps, days in touch with someone, time on screens), worked out on your device and never sent to an AI. Then your life, what Arise noticed, looking back, your check-ins and your goals, with your level and streak in one line at the bottom. In the System look it's **Progress**, with your status tiles on top.
- **The life check-in.** In the intro, and about once a month after that, you rate eight parts of your life from 1 (hard) to 5 (great): sleep, body and health, mood and mind, the people you love, work or study, money, fun and rest, and purpose. You can also pick up to two parts to grow first, what matters most to you, and what would make the next year a great one. Skip anything you like. Check in again any time on the **Me** tab (**Progress** in the System look).
- **The daily check-in.** **How are you today?** on Today: how you slept, your energy and your mood, from 1 to 5, and a few words if you like. About 20 seconds, and 5 XP a day. It goes into your journal, and folds away once you've answered all three.
- **GitHub.** Link the repositories you pick (Setup and connections, Accounts) with a read-only key you make for just those. Your commits go into your days, and the Markdown files at the top of each repository (README, your goals, notes) into what Arise knows, so the coach knows what you build and plan. The key is kept on your device and, with an account, in your account, end-to-end encrypted, so your other devices have it.
- **Google Drive.** When you link Google (Setup and connections, Accounts, on the web), you can also tick **Drive files you pick**, off unless you tick it. Pick Google Docs, Markdown or text files and PDFs from a search of your Drive, or paste a file's link, and their text goes into what Arise knows as notes, like GitHub's files. A file that changes is read again; one you take off the list takes its note with it. Marked **Less private** for one reason: Google's own file picker can't run inside Arise, so Google asks to let Arise see all your Drive files, read-only. Arise only ever opens the files you pick, straight from your device.
- **Calendars by link.** In Setup and connections, Accounts, add any calendar by its private link (ICS or webcal, with a name if you like): Google Calendar's secret address, an Outlook or iCloud calendar you published, a school or a team app. Arise reads it every hour and its events show on your **Calendar** and in your days, repeats, time zones, whole-day events and cancellations included. Rename or remove it there; removing takes its events out too. The phone apps read any calendar straight from its server. In a browser most calendar servers don't allow that, so for those you can turn on Arise's helper for that calendar, marked **Less private**: the link and your events pass through it while it fetches them, and it keeps nothing. The link works like a password: it's on your device and, with an account, in your account, end-to-end encrypted, so every device you sign in on has your calendars. Never in a backup.
- **Your history from other apps.** In Settings, **Your history**, bring in the files you can download from Google (searches, YouTube, Chrome), Google Maps Timeline, Spotify, Netflix, Apple Health and your bank, and your chats on WhatsApp, Telegram, Instagram, Facebook Messenger, X (Twitter), TikTok, Snapchat, Discord and LinkedIn. Arise reads each file on your device and uploads nothing. For chats it keeps who you talked with, when and how much, and the first few words of each day. The screen has the steps to get each file. Your chats with **Claude, ChatGPT and Gemini** come in the same way, from each app's data download (Gemini from Google Takeout): you pick which chats first, all ticked to start. Arise keeps each chat's title and your own questions, not the AI's answers. Afterwards, delete one chat or everything from that app, on all your devices. Notes come in too: an Obsidian vault or Notion export (as a zip), Apple Notes (from Apple's data download), Google Keep (from Google Takeout), Word files and PDFs (a scanned PDF has no words Arise can read), and Fitbit (steps, sleep and resting heart rate). **Export to Obsidian**, on the same screen, saves your whole life log as Markdown notes, one file for each day.
- **Your files.** On a computer (Chrome, Edge, Brave, Arc), give Arise a synced folder of your own once: your Filen folder, iCloud Drive, Dropbox or OneDrive. Arise keeps a backup there every day (the newest 7) and can put the browser extension there for your other computers. That folder's own app syncs it; Arise never signs in to any of them. On a phone, **Save backup** opens the share sheet, where you pick Filen or another app. Open it from **Setup and connections**, **Connections**.
- **GitHub backup** (optional, one of the extras in Settings, Advanced). Next to Your files, Arise can also keep the same daily backup in a private repository on your GitHub account (the newest 7, and **Back up now** any time). Each backup is locked on your device with a backup password first, so GitHub only ever sees scrambled data. Make a private repository on GitHub, then a fine-grained key (Settings, Developer settings, Personal access tokens, Fine-grained tokens) for only that repository, with **Contents: Read and write**, and paste it in with a backup password. If the repository isn't there yet and your key may make repositories, Arise makes it, private. The key stays on your device, never synced or put in backups. To restore, download a backup from the repository's backups folder and use **Load backup**: Arise asks for the backup password. If you forget it, nobody can open those backups.
- **Photos and files.** Keep photos and files with your days: add them to a note (**Add to your day**), to a day on **Days**, or in **Setup and connections**, **Photos and files**, which lists them all and shows how much is kept on this device and in the cloud. A day's photos show on **Days** for that day; tap one to see it, save a copy, keep it on this device only, or delete it from all your devices. Previews are made on your device, and big photos are saved smaller (2560 pixels across) to save space. With an account they sync, end-to-end encrypted: each file is encrypted on your device before it leaves, and another device fetches it only when you open it. Files over 20 MB, and over 250 MB in all, stay on the device you add them on, unless you use your own storage. **Your own storage** (in **Photos and files**, signed in): keep them in a free Cloudflare R2 bucket in your own Cloudflare account instead, 10 GB free and files up to 200 MB each. The sheet walks you through it: make the bucket, paste the CORS policy it shows (so only Arise's addresses may reach it), make an R2 API token for that bucket only, and paste the account ID, bucket name and the token's two keys. Arise writes, reads and deletes a test file before it saves them. Files are encrypted on your device first, so Cloudflare only holds scrambled parts under names that say nothing; their list and details stay in your encrypted cloud copy. The keys sync with your account, locked like the rest of your data, so your other devices can fetch the files, and they're never in a backup file. **Remove** stops new files going there; files already there open only while it's set up, or on a device that has them.
- **Your most-visited sites.** On **Today**, the sites you went to most in the last two weeks, one tap away, counted on your device from what the browser extension, a Chrome history import or the Mac helper logged. No site icons are fetched, so the sites learn nothing.
- **Location.** In the phone apps, Arise can note where you are: off (the start), places only (arriving and leaving), or a point every 5, 15, 30 or 60 minutes or a number you type. Exact, or rounded to about 1 km. Places never to note (home, a clinic, a friend's) are checked on the phone before anything is kept. Each day's places are on **Days**, under **Everything**, each with **Delete**, and you can delete a range of days at once. On iPhone the points are sparse while you sit still, since iOS can't wake an app on a timer.
- **Pause everything.** In Settings, **Pause everything** stops Arise noting anything from your phones, location, the Mac helper and the browser extension, for 1 hour, 1 day or until you turn it back on. It holds on all your devices, shows on **Today** while it's on, and nothing from while it was paused is kept.
- **Search your days.** The search box on **Days** finds anything in your log ("What did I do last Monday?"), and searches by meaning too: "exercise" also finds your runs, workouts and gym visits, "food" your lunches and restaurants. It all happens on your device, with no AI. For better search by meaning, **Search by meaning** on **Days** downloads a small model once (about 36 MB: all-MiniLM-L6-v2 from Hugging Face and the ONNX Runtime engine from jsDelivr, both pinned to exact versions and checked before they're kept). It runs on your device, reads your log in the background, and keeps what it makes on that device only (never synced; made again if needed). Your coach uses it too when it looks something up in your log. Until it's downloaded, or where it can't run, search uses lists of related words. **Remove the model** takes it all off the device.
- **Your day, written down.** Today opens with your day so far: your check-in, quests and workouts, and your phone, calendar and apps if you connect them. **Today's journal** has it hour by hour.
- **Add to your day.** From Today (**Add a note or a file**, under Today's journal) or from **Days**: a few words, a title and your mood if you like, and a file or photo if you like. A text file's words (a list, Markdown notes, a CSV) go into the note. For a photo or any other file, Arise keeps only its name, size and type for now. It goes into your days like any note, and only the private AI and the AI on your device read it, unless you allow more.
- **Setup and connections.** One screen for setting Arise up and everything it can read. **Your setup** at the top lists every part (account and sync, the AI coach, reminders, your phone, the app lock, linked accounts, this computer, your history and AI apps), says where each stands, shows how far along you are and what to do next, and takes you to where each is set up. Less private choices are marked. Below it: your phone (the iPhone or Android app), your accounts, this computer (the browser extension and the Mac helper) and your history from other apps' files. Open it from the **Days** tab, **Setup and connections**, or from Settings.
- **To-dos.** One-off things to do, on **Today**: add one (with a day and a time if it has them), tick it off, tap it to change it, and see what's coming up. Overdue ones stay at the top. With a time, Arise reminds you then: the phone apps always, the web app while it's open (on the lock screen it only says there's something on your list, unless you turn on details). Your coach sees the list, and they sync with the rest.
- **Calendar.** Its own tab (and from Today): everything with a day in one place. Your own events, your to-dos with a day, and events from your other calendars (Google, Outlook, the iPhone's or Android's, the Mac's, calendars added by their link, if connected), each in its own colour. Pick **Month**, **Week**, **Day** or **List** (the next 30 days), go back and forth or back to **Today**, and tap the colours at the top to show or hide where things come from. On a phone the week scrolls sideways. Tap any event to change it or cancel it, also one from another calendar: your change is kept in Arise on all your devices, and the other calendar stays as it is. A cancelled one is crossed out and stops reminding you.
  - **Your events.** Tap **New event** (or an empty hour in the week or the day): a title, all day or a start and end time, where, notes and a colour. It can repeat every day, every week on the days you pick, every month or every year, until a day or so many times. Reminders: at the time, 5, 10 or 30 minutes, 1 hour or 1 day before, as many as you like (a whole-day event's count from 9:00 that day). They come like a to-do's: the phone apps always, the web app while it's open, and only from your device: no server learns when your events are. Tap an event to change or delete it; for one that repeats, pick **This time only** or **Every time**.
  - **Other things on it.** A to-do opens its own sheet. An event from another calendar opens to read only: change it in that calendar.
  - **Calendar files.** **Import a calendar file** brings a .ics file (from Google, Outlook or Apple) in as events of your own, repeats and time zones included, and its to-dos onto your to-do list (with the day and time they're due, marked with the calendar's name); the same file again changes them instead of adding them twice. A to-do you ticked off or deleted in Arise stays that way. **Export your events** gives yours as one .ics file for any calendar app.
  - **Private.** Your events are locked on your device before they sync. Not even Arise or its cloud providers can read them. Your coach sees the next 7 days of them (titles and times).
- **Arise for your AI apps.** Turn on **Show the extras** in Settings, **Advanced**. Then in **What Arise knows**, **Connected apps** gives each app its own private link to you, with only what you pick: a buddy app, Claude Desktop or Cursor (through the [Arise MCP server](../mcp/README.md)), or, if you turn it on for that app, **Claude, ChatGPT or Gemini on the web**. On the web it's marked **Less private**, has an end date you pick, can be allowed to add notes to your days ("log that I ran 5 km") and to-dos to your list ("remind me to call mum on Friday"), and Arise shows what each app did and when.
- **Your plan.** On **Today**, Arise plans the rest of your day: your calendar events and timed to-dos stay where they are, and your quests, to-dos, the workout and work on milestones coming up fit around them, with hard work in the hours you think best (Settings, **Your plan and next steps**; at first worked out from when you wake). After a short night the day is lighter and hard work comes first. When the day changes (a meeting moved, something new in your calendar), the plan changes and says what moved. **This week** shows how full each day is and where what's left fits best. It's worked out on your device, with no AI. It only suggests: you decide. Your coach sees it and can talk it through (**Walk me through today** on Coach).
- **Heads up.** Early warnings on **Today**: a milestone due within a week with nothing done for that goal lately, your sleep sliding (a week 45 minutes or more under the weeks before, more urgent before an exam or interview), and someone you were in touch with most weeks who has gone quiet for 3 weeks. Put any of them away and it stays away on all your devices.
- **Decisions.** On **Coach**, **Help me decide**: write the choice you're facing. Arise lays out 2 to 4 options side by side, with what each costs you and what it moves you toward, says which it would pick and why, and what it doesn't know, from everything the AI you use may read. You choose (or save it without advice), say what you expect, and pick when Arise should check back (2 to 12 weeks). On that day **Today** asks how it went. Your coach reads your past decisions and how they went, so its advice learns what works for you. Decisions are locked on your device before they sync.
- **Next-step messages.** A few messages at the right moment with your next step: a warning in the morning, a heads-up 10 minutes before the hard parts of your plan, a decision to check back on. You set how many a day (none to 5, 2 to start) and the hours Arise stays quiet (22:00 to 08:00 to start), at least 90 minutes apart. They come with your notifications on: the phone apps plan them on the phone, the web app shows them while it's open. On the lock screen they're plain words ("Your next step") unless you turn on details.
- **What Arise noticed.** After a week or so, the **Me** tab shows what goes with your good days. It compares your energy, your mood and the days you finish your quests with your sleep, steps, workouts, time with people, screen time and busy days. It's worked out on your device, with no AI, and only from at least 4 days on each side. It shows what goes together, not what causes what.
- **Looking back.** Short write-ups of your last week and your last month, on the **Me** tab, from what Arise learned about your days.

Your coach sees all of this, not just your goals (see [The AI coach](#the-ai-coach)). Your life check-in and daily check-ins are your own answers, so any AI coach you pick can read them.

## Your list

One place for the things you're keeping track of: applications, posts, events, research, places to live, and trials (people trying something you make, and what they said).

- **Add one:** open List and write a sentence, like "Apply to the Northwind fellowship by 12 January". Arise works out the area and the date on your device, with no AI. You can also write it in the box on Today.
- **Each one has** where it stands (change it right in the list), a next step, a date, a link and notes. Tap its name to open it.
- **Reminders:** 7, 3 and 1 days before the date and on the day, once reminders are on. The reminders server never sees what they say. On a locked screen they stay general unless you turn details on. In a browser they come while Arise is open; the phone apps don't need to be.
- **Add from a file:** notes (.md, .txt), a spreadsheet saved as .csv, or .json. Arise reads tables, and lines of a list with a date or a link. You see everything it found first and tick what to add. It leaves out what's past, what you already have, and lines that look like health, passwords, bookings or cards. That check goes by words, so look through the list too.
- **Look at a file every day:** give Arise the address of a file on your GitHub that keeps getting new things. It needs your GitHub key, with that repository. While Arise is open it looks every few hours, and new finds wait on your list. Keep one or drop it; a dropped one stays away. GitHub can see that file, so keep private replies out of it.
- **Who sees it:** your list syncs end-to-end encrypted, like the rest. The coach can use it. Trials and notes only go to an AI you let read everything.

## Goals and quests

Goals are optional. A goal can be anything: fitness, learning, career, money, health, mind, creative work, relationships or a habit. Each one has:

- **Quests**: the small actions you tick off. Every day, on set weekdays (weekdays, weekends or your own pick), or a number of times a week on any days. A quest can have an amount, like 30 min or 20 pages. Each area comes with ideas to start from, and the AI coach can suggest quests for any goal.
- **Measures** (optional): numbers that show progress, like savings, a test score or your weight, with a start and a target. Log them whenever you like and they get a chart.
- **Milestones** (optional): checkpoints with a date.

Today shows every quest due across your goals. A day counts for your streak when everything due that day is done (and, with the workout plan, the day's training or a rest day). Quests done "a few times a week" don't break the streak on any one day; they count by the week, starting with their first full week. Each week (Monday to Sunday) also has a free day off: the first day you miss doesn't break your streak, but a second one does. Falling one short of a weekly target counts as one missed day. You can turn this off in Settings, under **Streak**. You earn 10 XP a quest (+5 for reaching its amount), 100 a milestone, 5 a measure logged and 300 for a goal you achieve. In the System look, stats grow with the kind of quest: VIT for fitness, INT for learning, career, money and creative work, SEN for health, mind, people and habits (plus STR and AGI from the workout plan).

Goals can be paused (their quests leave your list) or marked achieved. Workouts from before goals existed become a Fitness goal using the workout plan, with all their history.

### Study

Arise can help you learn your course, in rounds of about five minutes. You need a **study link**: a code made from your own course materials (for example by the Canvas sync in a separate private repo). Turn on **Show the extras** in Settings, **Advanced**, and paste it there under **Study**, or open it as a link. It syncs to your other devices.

- **Today** shows your tests coming up, with a countdown, and **Play a round**.
- **A round** is ten questions: multiple choice, or a question you answer in your head and then check. Each answer is explained, with where it comes from (which lecture, which slide). On a laptop, answer with the number keys.
- **Cards you miss come back** at the end of the round and again soon. The ones you know come back less and less often: after 1, 3, 7, 14 and then 30 days.
- **The Study page** shows each module, how much of it you know, and each week's topics. Tap a topic to play just that.
- **XP:** 20 for each round (up to four a day) and 2 for each answer right first time. A round counts for your streak and raises INT.

The questions are kept on your device. The pack is stored online only in encrypted form, and its key is only in your study link.

### Sharing a goal with a friend

On the Goals tab, **Share progress** on a goal makes a link to a page that shows how it's going. Send it to a friend (Copy link, or Share… for the share sheet). It needs an account, since the page is kept in the cloud. Your friend doesn't need Arise or an account: the link opens a read-only page, with no intro, and nothing is kept on their device.

- **What the page shows:** the goal's name and area, your first name if you turn on **Show my name** (off by default), your streak, the goal's quests and their streaks, its last 28 days (done, missed or a day off), the latest number and target of each measure, the milestones you reached, and when it was last updated. Never your journal, your chats with the coach, your other goals, your weigh-ins, your email or your account code.
- **Who can read it:** anyone who has the link, and nobody else. The page is end-to-end encrypted with a key that's only in the link, after the `#`, which browsers never send to a server. Not the people who run Arise, not Google.
- **What else the link shows:** what the server sees too. That's your account's ID (a random code from Firebase, not your email or account code) and when the page was last updated. So anyone who has two of your links can tell they're from the same account, even if only one shows your name.
- **It keeps itself up to date** a few seconds after each change to the goal, and after each sync, from any device signed in to your account.
- **Stop sharing** deletes the page, so the link stops working for good. **New link** replaces it: the old link stops working for good. Deleting the goal, or your account, does the same to its page. What stays at an old link is an empty marker, with nothing in it, so nobody can ever put another page behind that link.

How it works (`src/share.ts`, `src/lib/share.ts`, `src/share-view.ts`): each share is a random 128-bit id and a random AES-256-GCM key, and the link is `<site>#share=<id>.<key>`, both in base64url. The page is a small JSON snapshot, sealed with that key and bound to the id (AAD `share/<id>`), kept at `shares/<id>` as `{ owner, iv, ct, v: 1, updated }`. The database rules let anyone fetch one by its id, and only the account that made it update it, in that shape (base64, up to 20,000 characters). An account can list only its own, which deleting the account uses to turn them all off. Turning a link off (Stop sharing, New link, deleting the goal or the account) writes `{ v: 1, off: true }` over its page, and the rules let nobody change or delete that. So a link that's off stays off, even for someone who has it and makes an account of their own: they can't put a page of theirs behind it. The goal keeps its link (`goal.share`) in the synced data, so every device keeps the page up to date, and a device that finds its page off forgets the link. A friend's browser reads the page with one plain request to Firestore's REST API (not the Firebase SDK, which keeps a note in the browser's storage) and doesn't load the app at all.

**Before 1.3 goes live,** publish the database rules with `shares/` in them: `npx firebase-tools deploy --only firestore:rules` (or paste `firestore.rules` into the Firebase console, Firestore, Rules, and Publish). Until then, making a link fails with "The cloud database said no", and so does deleting an account (it lists the account's pages first). Everything else keeps working. Don't turn on App Check enforcement for Firestore: a friend's browser fetches a page without it (see docs/LAUNCH.md).

## The home workout plan (optional)

For a Fitness goal you can switch on Arise's home workout plan. Three workouts, A, B and C, done in turn on whatever days you can. 6 a week is ideal (each one twice), 4 is the minimum. No fixed weekdays, so a busy week or a trip doesn't wreck it. You just do the next one.

A and B build a V-taper upper body, arms and abs. C builds your legs and your first-step speed for football. It follows what the research says works: sets taken close to failure, every muscle trained about twice a week, exercises that load the muscle in its stretched position, and short all-out sprints and jumps with full rest. In C, acceleration sprints come right after a short warm-up, because the first 5 m is where most wingers lose races. Hill sprints and partner band sprints make those first steps harder to push, and horizontal jumps and single-leg strength back them up.

**A: Back and biceps.** Wide-grip pull-ups, band straight-arm pulldowns, band rows, band lateral raises, chin-ups, band curls, hanging leg raises. Without a bar: band lat pulldowns, band underhand pulldowns and reverse crunches instead of the three bar exercises.

**B: Shoulders, chest and triceps.** Pike push-ups (working up to wall handstand push-ups), deep decline push-ups, chair dips, band overhead triceps extensions, band lateral raises, band face pulls, band kneeling crunches.

**C: Speed and legs.** Pogo hops, acceleration sprints, broad jumps, flying sprints, Bulgarian split squats, single-leg Romanian deadlifts, single-leg hip thrusts, single-leg calf raises. The sprints need a bit of space outside; skip them if you can't get out.

**Bulk and cut versions.** Bulking and maintaining use the full plan. Pick Cut (on the Plan screen or on Training) and the app switches to the cut version: the same exercises and effort with about a sixth fewer sets. One set comes off curls, leg raises, pike push-ups, dips, triceps extensions, crunches and the four strength exercises in C, because football already loads your legs and you recover less while eating less. Pull-ups, pulldowns, rows, lateral raises, face pulls, sprints and jumps stay full. Hard sets are what keep muscle on a cut; the extra sets pay off when you're eating enough to grow.

**Equipment.** Resistance bands with a door anchor (a knotted towel shut in the door works too), a backpack you can put weight in, a bed, a couple of chairs and a step. Get bands in 3-4 strengths, because lateral raises need a light one and rows and pulldowns need a heavy one. A pull-up bar is best for A, but it doesn't have to be at home: set **Pull-up bar** in Settings to **Near home** (say, one in a park) and A asks whether you're at the bar or at home. At home, or with **None**, pull-ups, chin-ups and hanging leg raises become band lat pulldowns, band underhand pulldowns and reverse crunches, with the same sets. Nothing else is required. If you want to spend money, the upgrades worth it, in order:

1. Adjustable dumbbells (up to about 20-25 kg each). Heavy leg work is the one thing a backpack can't fully replace, and it matters for size and your first steps.
2. A sprint resistance harness, so a mate can hold you back on acceleration sprints. A band round your waist works too.
3. Parallettes or dip bars, for deeper dips and push-ups than chairs allow.
4. A weight vest, only if the backpack gets uncomfortable. It does the same job.

On a football day, if C is next, the app gives you A or B instead and keeps C for another day. Try to do C at least two days before a match.

If you aim for 5 sessions a week, you get 2 rest days. Taking one from the Today screen keeps your streak going. Skipping without one uses up the week's free day, and a second skip breaks it.

Food and sleep matter as much as the sessions: 1.6-2.2 g of protein per kg of bodyweight a day (near the top on a cut) and 7-9 hours of sleep. The target is about 10-12% body fat all year, so abs show and you keep your speed. For a winger around 178 cm that means building up to roughly 74-78 kg over a few years. Above 13%, cut first. At 10-12%, bulk slowly and cut back when you pass 13%. Keep the effort the same in both; food decides the direction.

The original weekly split (four workouts over six fixed weekdays, Thursday off) is still there under Plan, Plan type. That picker is hidden while a plan the AI coach redesigned is in use.

## What else it does

- Your places on a map (Me, People and places): where your time goes, with visits and time for each place, and names like Home or Lab. Drawn on your device; the street map underneath is optional and less private.
- Your world (Me, People and places): your goals, people and places as a constellation, a turning globe or a simple list.
- Look back (Days): any day, month or year, and what Arise knew about you then. Fix any record that's not quite right, or teach Arise what's true, and it stays fixed.
- Photos and files as a file manager: folders (link one to a goal as a project), search, sorting, grid or list, the trash (30 days) and a finder for exact copies.
- A quick one, on Today: short questions from your coach that act on your answer.
- Morning brief: your day in a few lines, on Today and as a notification at the time you pick.
- Invite people to an event: add who's coming, then send the invite file yourself.
- Rules for each AI app (Me, AI apps): may just do, ask me first, never, and house rules.
- Plan it with someone (Calendar): a private link to an event, with who's in, and updates when you change or cancel it.
- The story of each day (Days) and of each month and year (Look back), written on your device.
- File versions (up to 20), clearer names, previews, and Working on and Finished folders.
- Life areas you can write in, with key items, labels and links; flags on facts (never send to an AI, check again, confirm, settle clashes).
- What was sent to an AI (What Arise knows), how well Arise knows you, and at most 6 quick questions a day.
- AI apps on the web: Read, Add, Read files and Save files, with one shared folder.
- Mail for AI apps on the web (Me, AI apps, off until you turn it on for each app): the app can check your inbox through Arise. It gets your recent email from the Gmail and Outlook accounts you linked (who wrote, the subject, the date, a short preview and which account, never the whole email) for the last 30 or 90 days. Leave out senders, labels or accounts with commas. Mail from the NHS, your GP, pharmacies and clinics stays out unless you tick **Health mail too**, and a rule that says never about your health or money keeps that mail out whatever you tick. Tick **Teams chats too** to add your Teams chat messages.
- Teams chats (Setup and connections, Accounts, Microsoft): tick **Teams chats** when you connect, and Arise reads who wrote, when, which chat and a short text, from the last 30 days and then what's new. Channel posts need an administrator, so Arise doesn't ask for them. If your school or workplace doesn't allow it, Microsoft asks for an administrator's approval: connect again without Teams chats, and mail and calendar work as before.
- Your website (Me, once the extras are on in Settings, Advanced): write pages and posts and publish them to GitHub Pages in your own account, with an optional visit counter.
- Gemini in your browser (Settings, AI coach; less private): your coach asks Gemini in your own browser tab through the Arise extension.
- Your own database (one of the extras in Settings, Advanced; less private): a readable copy of what you pick in a Turso database you own (docs/OWN-DATABASE.md).
- Photos and files in your own private GitHub repositories, locked first, next to Cloudflare R2.
- Your week (Today, Sunday afternoon and Monday morning) and Focus (Start on a block of your plan).
- People (Me): who to reach out to, people you mark close, birthdays and dates with reminders.
- Habits that learn (Me) and Money (Me): what came with your best days, and where your money went, from bank statements, on your device.
- Talk instead of typing: voice notes turned into text on your device after a one-time download (about 54 MB, or 40 MB with search by meaning on).
- Push to talk: hold Talk in the box on Today while you speak, and let go. Or tap it to start and tap Stop. To start from a phone Shortcut, open Arise's web address with `#talk` at the end.
- Meals: write "had plov for lunch", "ate 2 eggs and toast" or "breakfast: porridge" in the box on Today. Arise guesses the calories and protein from a food table on your device, shows today's meals and total on Today, and your coach can see the last week's totals. It's a rough guess, and food it doesn't know isn't counted.
- Trackers (Today, and Me under Goals and trackers): write what you want to track, like "water I drink", "books this year", "how often I call mum" or "trip to Rome", and Arise builds a small page with counts, lists, checklists and a chart. Steps, sleep, calls, meals, spending and workouts fill in from your device where they can. Common ones are built on your device; for anything else, only your words go to the AI you picked. Pin one to Today for a one-tap +1, and export any as a CSV file.
- Loose ends: Arise notices "I'll..." and "need to..." in your notes and asks later whether it happened. On quiet days, one getting-to-know-you question.
- Coach chats: separate chats you can rename, delete or forget all at once, and Ask how I'm doing.
- Descriptions of your notes and files (Settings, Your life log, off until you turn it on): a one-line description, a tidy copy and tags, with the private AI.
- Your links (Days): every link in your notes, with search, and Keep a copy to read a page later.
- The browser extension can save the page you're on and show your reminders even with Arise closed.
- Passkeys (Settings, Account, More): sign in with your face, fingerprint or screen lock, and where your device can, unlock your data with it too.
- System health (Setup and connections): one check of sync, the AI, reminders, AI apps, calendars and storage.
- One box on Today: write anything, and Arise works out on your device if it's a to-do (with its day and time), groceries, money owed, a meal, a question for your coach or a note for your day. It shows what it will save first, and you can pick another kind.
- Who owes whom: money you lent or borrowed, per person and currency, with a day to pay it back. Tap a person to mark things paid back.
- Groceries: a shopping list on Today. Tick things as you buy them, then clear them.
- What matters, and when: tap What matters on your plan to see the next 14 days in four boxes (Do now, Plan ahead, Keep it light, Can wait), from your to-dos, calendar, goals and money you owe. Tick Matters a lot on a to-do to move it up.
- Write it my way, on Coach: rough notes in, a message, email, post or comment out, sounding like you. Paste a few of your own messages once so it can copy your tone. Only those words go to the AI.
- Do it for me, on Coach (one of the extras in Settings, Advanced; on a computer, with the browser extension): say a task and a website ("book a table for 2 on Friday at 7 pm"), and Arise does it in a tab of your own browser, one step at a time. It asks you in the extension's window before anything that sends, pays, buys, books, signs, deletes or agrees to something, every time. It never reads or fills passwords, card numbers, codes or bank details: you type those. The AI you picked reads the page's text (Less private unless it's the private AI or one on your device or computer). Stop ends it at once, and a list of what was done stays on this device.
- For the workout plan: shows a how-to video for every exercise, photos for most, and what to do when it gets too easy.
- Fills in your reps from last time and tells you when you've hit the top of the range on every set, so you know to make it harder.
- Tracks streaks, a 16-week calendar, each quest's own streak and rate, a chart for every measure and exercise, and your full history.
- Suggests an easy week (half the sets) every 6 to 8 weeks.
- Bulk or cut: log a weekly weigh-in (weight, waist, shoulders) and it shows whether you're gaining or losing at the right pace, plus your shoulder to waist ratio.
- Played football? Tap it and a legs session gets moved to another day.
- A daily check-in: how you slept, your energy and your mood (1-5), and a few words, which the coach can reflect on.
- Reminds you every day with a different message: a morning reminder, plus an evening check if the day isn't done. See [Reminders](#reminders).
- An optional app lock: a passcode, or Face ID or Touch ID in the web app (the iPhone app uses a passcode).
- Works offline once it's been opened (videos, photos you haven't viewed yet, the AI coach and sync still need internet).
- Lets you save a backup and load it on another device (a locked one from GitHub backup asks for its backup password). On a new or erased device, loading a backup restores everything. Otherwise it adds the goals, ticks, measures, workouts, logs, weigh-ins, football days and rest days from the file to what's already there, and the plan and settings on that device stay as they are. With an account you don't need this, because sync does it for you.

## Reminders

A notification every morning at the time you pick, with a different message each day (written for your goal by the AI coach, if you like), and an evening check on days that aren't done yet. Done days, rest days and days with nothing due stay quiet.

- **The app installed from the website** gets them on iPhone and iPad (iOS 16.4 or later, from the Home Screen), Android, and in Chrome, Edge, Firefox and Safari on a computer. Turn on Settings, **Reminders**, **Notifications on this device**, then pick the times. They're set per device, so a phone and a laptop can have different times, or only one of them can have reminders. On iPhone and iPad, Safari itself can't get notifications: add Arise to your Home Screen first, then turn them on there.
- **The iPhone app** plans its own on the phone (see [The iPhone app](#the-iphone-app)).
- **Any calendar app:** **Add reminders to my calendar** in the same place adds 6 months of reminders as calendar events with an alert.

How the web app's reminders stay private: a small server (`worker/reminders`, a Cloudflare Worker) sends a push at each reminder time. It knows the device's push address, its time zone, the reminder times, which weekdays have anything due and the last day the app said was done, and nothing else: no account, no name, no goals. A push only says which reminder it is (morning or evening) and the date, encrypted so only that browser can read it, and it's delivered by the push service of the browser's maker (Apple, Google, Mozilla or Microsoft). The words come from the device itself: the app keeps the next two weeks of reminder texts where its service worker can find them. When the day gets done, the app tells the server, which skips that day's evening check. Turning reminders off deletes the device from the server.

### Setting up the reminders server (once)

Until it's set up, Settings only offers the calendar. It needs a free Cloudflare account and nothing else: no keys and no database to create. The quickest way sets up the private AI proxy at the same time. On a Mac (or Linux), in a copy of this repo (a downloaded .zip works too, no git needed):

```sh
bash scripts/setup-workers.sh
```

It logs in to Cloudflare, deploys both Workers, asks for the Tinfoil API key without showing it, and prints both addresses. Put the reminders address in `src/reminders-config.ts` (`server`) and the AI one in `src/ai-config.ts` (`proxy`), then push to `main`. Step by step, and how it works: `worker/reminders/README.md`.

## The AI coach

The coach can think in five places. Pick one in Settings, **AI coach**; by default the app picks the first private one that's ready (your computer's AI once you've set it up, then the private AI, then this device). **Learn more**, under the free AI, compares them in plain words.

- **Private AI** (recommended). An open model in [Tinfoil](https://tinfoil.sh)'s secure enclaves. Before anything is sent, the app checks the enclave is running the exact published code on genuine confidential-computing hardware, then encrypts the request to it. Nobody in between can read it, including the people who run Arise. 5 questions a day free with an account, all day with Arise Private (below). Under **Model** you can pick another model the enclave offers; gpt-oss-120b is recommended. Bigger models can be slower, and each answer costs Arise more. It goes live once the proxy in `worker/ai-proxy/` is deployed (see its README, or run `scripts/setup-workers.sh` as in [Reminders](#setting-up-the-reminders-server-once)).
- **On this device.** Chrome's built-in model on laptops and desktops (Chrome 148 or later; not phones yet). Nothing leaves the computer and it works offline.
- **Your computer's AI** (optional). An open model in [Ollama](https://ollama.com) or [LM Studio](https://lmstudio.ai), free apps you install on your own laptop or desktop. Arise talks to it on that computer, so nothing leaves it: no account, no keys, no limits, and it works offline. It answers while Arise is open on that computer (phones use the private AI). It's off until you pick it; from then on the app picks it first whenever it answers, and the private AI when it doesn't. Details below, in [Your computer's AI](#your-computers-ai).
- **Free AI** (less private). The same open model (gpt-oss-120b) on [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/), through the same proxy. Free with an account, with a daily limit. Under **Model** you can pick the smaller gpt-oss-20b instead: it's faster and stretches the free allowance. **Less private**: Cloudflare's servers can read what the coach sends while they answer (Cloudflare says it isn't used to train AI), so the app never picks it by itself and asks you to say yes first.
- **Your own AI service.** An API key from Claude (Anthropic), Gemini (Google), OpenAI, OpenRouter or Groq, or any other service that uses the OpenAI format (you add its address in Settings). **Not private**: that company can read what the coach sends it, so the app asks you to say yes to that first, naming the company. Paste a key and the app works out which service it's for. Claude goes through Anthropic's JavaScript SDK; the others are plain web requests.

**Arise Private.** Everything else is free: the AI on your device, your own AI keys and the free AI. Each private AI answer costs Arise money, so the private AI answers 5 questions a day for free, and all day with Arise Private, for $5 a month or $48 a year (Settings, **AI coach**; paid through Lemon Squeezy, who see your name, email and card, while Arise's server only keeps whether you have the plan and until when). Without it, the daily message, learning from your days and the journal written by AI don't use your private questions: the AI on your device does them, or they wait.

Have ChatGPT Plus or Claude Pro? Those subscriptions only work in their own apps. For Arise, make an API key (pay as you go), use OpenRouter, or use the private or free AI.

The models you pick for the private and free AI are saved with your account, so they follow you to your other devices.

Everything else in the app works without any AI.

- A short intro when you first open the app asks how your life is going, where you want to grow, what matters to you, a goal if you have one, your schedule and what usually gets in the way.
- A personal message on the Today screen each day.
- A quick read on your daily check-in if you want one.
- A chat with quick buttons: your week, what helps you, a deep review of everything, whether a goal is right for you, a hard day, a busy week and getting back on track.
- It can redesign your plan around your goal or situation. You see it first and nothing changes until you hit Apply.
- It can write your reminder texts.

It's built to help you live well, not to push one goal at any cost. Replies are short, look at your whole life first, and end with one next step when that helps. If a goal is costing you sleep, health or people you care about, it says so once and then respects your call.

To use your own service, create an API key with one of them ([Claude](https://console.anthropic.com/settings/keys), [Gemini](https://aistudio.google.com/apikey), [OpenAI](https://platform.openai.com/api-keys), [OpenRouter](https://openrouter.ai/keys), [Groq](https://console.groq.com/keys)) and paste it into Settings, **AI coach**. Gemini and Groq have free tiers with daily limits, which is plenty for trying it out. On OpenRouter without credit, pick a model ending in `:free`. Claude and OpenAI need paid credit, usually a few cents a day here.

Each service has a recommended model. On Gemini that's the newest stable Flash model your key can use, and if it's busy another one stands in for a while. The **Model** list in Settings shows every model your key can use, or you can type any model name; each one is tested as soon as you pick it. Settings shows a cost estimate for Claude's default model (Claude Opus 5.5) and token counts for everything else.

### Your computer's AI

**On a Mac**, one command does it all. Settings, **AI coach**, **Your computer's AI** shows it with a Copy button. Open Terminal, paste it and press Return:

```
curl -fsSL https://raw.githubusercontent.com/abyyworld/arise/main/scripts/local-ai-mac.sh | bash
```

It installs Ollama (with ollama.com's own installer) if it isn't there, lets Arise's website talk to it (it adds Arise to `OLLAMA_ORIGINS`, now and at every login, keeping anything already there), starts Ollama again, and downloads a model that fits the Mac's memory: `qwen2.5:7b` below 24 GB of memory (about 5 GB to download), `qwen2.5:14b` from 24 GB (about 9 GB), `qwen2.5:32b` from 48 GB (about 20 GB) and `qwen2.5:72b` from 96 GB (about 47 GB). To pick another: `curl ... | ARISE_MODEL=llama3.1:8b bash`. Running it again changes nothing that's already right. The script is [scripts/local-ai-mac.sh](../scripts/local-ai-mac.sh).

**On Windows**, install Ollama from ollama.com. In PowerShell run `setx OLLAMA_ORIGINS "https://abyyworld.github.io"`, quit Ollama (its icon by the clock) and open it again, then `ollama pull qwen2.5:7b`. **On Linux**, `sudo systemctl edit ollama`, add `[Service]` and `Environment="OLLAMA_ORIGINS=https://abyyworld.github.io"`, then `sudo systemctl restart ollama` and `ollama pull qwen2.5:7b`.

**LM Studio** works too: download a model (for example Qwen2.5 7B Instruct), then in the Developer tab start the server and turn on **Enable CORS** in its settings. Load the model with a context length of 16384 or more.

Then in Arise: Settings, **AI coach**, **Your computer's AI**, **Check again**. Chrome and Edge ask once to let the site reach apps on this device: choose Allow. Safari doesn't allow websites to reach apps on the computer, so use Chrome, Edge or Firefox there.

Arise finds Ollama (`localhost:11434`) and LM Studio (`localhost:1234`) by itself and picks the best model it finds (Qwen, Llama and Gemma first, then the biggest); you can pick another under **Model**. Ollama's cloud models never answer: they run on ollama.com, not on your computer. Small models chat, but only a big one (70B or more) writes your memory and journal, like with any AI; a model Arise doesn't know can be trusted for that under **Model**.

## Accounts and sync

Accounts are switched on. They're optional: without one, everything stays on the device.

With one, your data still lives on your device first, and an end-to-end encrypted copy is kept in your own private space in the cloud, so the same history shows up on every device where you sign in, and a lost phone doesn't mean lost progress. Sign in under Settings, **Account**, or on the intro screen with **Already have an account? Sign in**. The AI key and AI service settings, the notification switch (and on the web, the reminder times), AI usage counts and a workout in progress stay on each device.

**Connect your phone or laptop.** On a device where you're signed in: Settings, **Account**, **Connect your phone or laptop**. Point your phone's camera at the code and open the link. For a laptop, or the Arise app on a phone, choose **Connect with a code** on its sign-in screen and type the 12 letters and numbers. Both show the same six-digit number: check it, then choose **Yes, connect it**. If you typed your password in the last ten minutes it isn't asked again. The code works once, for five minutes. Your key goes over locked so that only the device you said yes to can open it: not the server, and not someone who saw the code. On an iPhone, the camera opens the link in Safari. Arise on your home screen keeps its own sign-in, so type the code there.

**Sign in with Google** (on the web, optional, marked **Less private**). **Continue with Google** on the sign-in screen, or **Sign up with Google**, then make or type your **Arise password**. Google only proves who is signing in, through a plain Google sign-in window (no Google code runs inside Arise). Your Arise password still locks your data on your device, so neither Google, nor anyone who gets into that Google account, can open it. Google does learn that you use Arise. A new account made this way works with its email and Arise password too, so the phone apps (where a sign-in window can't open) sign in as usual. Signed in already? **Account**, **More**, **Also sign in with Google** adds it to your account (email or account code), and **Stop signing in with Google** takes it away. If Google's sign-in ever removes your email login (Firebase does that for an email it hasn't checked), unlocking with your Arise password puts it back.

How the encryption works (`src/lib/crypto.ts`, `src/account.ts`): your password is stretched on your device (PBKDF2, 600,000 rounds, salted with your email or account code) into two separate keys. One is what Firebase gets as your password; the other unlocks a random data key (AES-256-GCM) that encrypts everything you sync. The data key is also locked with your recovery code, which is how a forgotten password gets reset without anyone else being able to. The database rules (`firestore.rules`) only let a signed-in person reach their own data, and only accept it encrypted.

With **Email reset**, the keys document also holds the data key itself (`byEmail`, its 32 bytes in base64), and the public `recovery/<email>` record says `email: true`, so the app knows the kind before signing in. Only the database rules protect that key: just the signed-in account can read its keys document, but anyone who runs the Firebase project (or Google) could. So could anyone who gets into the account's email, by setting a new password. **Forgot password?** then sends Firebase's own reset email, which only these accounts get from the app. Firebase's reset page stores the new password as typed, so on the next sign-in the derived value fails; the app then tries the typed password once, opens the data key from `byEmail`, wraps it for the new password with a new recovery code (the old one can't hold the new Firebase password), and sets Firebase's password to the derived value, so the typed one is never sent again. Recovery code accounts get no reset email from the app. If one gets one anyway (anyone can ask Firebase for one), **Forgot password?** with the recovery code asks for the password set from it too.

Anyone who gets into an account's email can set a password that way, sign in without the app, and write what the rules allow: `email: true`, and a `byEmail` key of their own, so that the data would go up under a key they know. So neither is taken on trust. The app only uses `byEmail` when the record says `email: true` too, and the key passes a check: on a device that synced with the account, it must be the key it synced with (the sync info keeps a value sealed with it); on a device that synced before it kept one, it never passes; on a new device, it must open the cloud copy. If not, the recovery code unlocks the data, and Email reset goes. A device that knows the account as a Recovery code account never sends a typed password for it, and never syncs under a key other than the one it synced with. A new device can't tell a key put in with the cloud copy deleted, so after a reset email it says plainly that the account uses Email reset. The keys and the record are put in step when a signed-in device looks at them, or writes the keys: Email reset stays only if the key is the account's own and the record says so, and otherwise goes. A key that was ever kept for Email reset gets `wasEmail: true`, so the app never says it's end-to-end encrypted with nobody else able to read it.

How syncing works: every change is stamped, and so is every delete. A few seconds after a change it's sent up, and when the app opens or comes back to the front it checks whether another device changed something. If only one side changed, that side wins. If both changed, everything added on either device is kept, everything deleted on either device stays deleted, and settings and the plan come from whichever changed last. **Sync now** in Settings does it straight away. Big histories are split across several cloud documents and written in one go, so nobody ever reads half a version. A device with an older app never touches data saved by a newer one; it updates itself first.

**Before this version goes live,** the new database rules must be published, or Email reset accounts can't save their keys (`byEmail`, `wasEmail`, `email`): `npx firebase-tools deploy --only firestore:rules` (or paste `firestore.rules` into the Firebase console, Firestore, Rules, and Publish). The new rules still take everything older app versions write. Firebase's password reset email works as it comes (Authentication, Templates, Password reset); its link opens Firebase's own page for the new password.

It runs on Firebase's free Spark plan, which allows about 1 GB of data and tens of thousands of reads and writes a day.

**Using your own Firebase project (forks only).** This repo is already connected, so collaborators don't need this. For a fork: create a project at [console.firebase.google.com](https://console.firebase.google.com) (skip Google Analytics). Under **Security**, **Authentication**, turn on Email/Password. Under **Databases & Storage**, **Firestore**, create a database in production mode, then paste `firestore.rules` into its Rules tab and Publish. Finally, under Settings, **Project settings**, **Your apps**, add a Web app and copy its config into `src/firebase-config.js`. The config isn't secret; the rules are what keep each person's data private.

## The iPhone app

The same app, wrapped as a real iPhone app with [Capacitor](https://capacitorjs.com). On top of the web version it gets:

- Notifications planned on the phone itself, with no server involved. One every morning at the time you pick, with a different message each day, and an evening check on days you haven't trained yet. Done days, rest days and football days stay quiet. Morning reminders are planned about 6 weeks ahead and evening checks 2 weeks ahead, and both are topped up every time you open the app.
- A copy of your data in the Files app (On My iPhone, Arise), which the app loads back if iOS ever clears its storage. While the app lock is on, the copy is kept inside the app instead, where the Files app doesn't show it.
- Backups go through the share sheet (Save to Files, AirDrop, Mail), and videos open in the YouTube app.

It updates itself like the web app (see [Updates](#updates)): every deploy also publishes the new version for it, and it downloads that, checks it and switches to it. You only install a new Arise.ipa when Settings, **App updates** asks you to.

Every push to `main` that changes the app builds it on GitHub (see `.github/workflows/ios.yml`) and puts `Arise.ipa` on the [ios-latest release](https://github.com/abyyworld/arise/releases/tag/ios-latest). The file isn't signed yet. An iPhone only installs apps signed with an Apple ID, so you sign it with your own when you install it. The free way:

1. [Download Arise.ipa](https://github.com/abyyworld/arise/releases/download/ios-latest/Arise.ipa).
2. Install [Sideloadly](https://sideloadly.io) on a Mac or Windows PC. On Windows you also need iTunes and iCloud from Apple's website (not the Microsoft Store versions).
3. Plug in your iPhone, unlock it and tap Trust.
4. Drag `Arise.ipa` into Sideloadly, type your Apple ID and press Start.
5. On the iPhone, go to Settings, General, VPN & Device Management and trust your Apple ID. Then turn on Settings, Privacy & Security, Developer Mode and restart when it asks.
6. Open Arise and tap **Turn on** under daily reminders.

With a free Apple ID the app stops opening after 7 days until you sign it again. Run the same steps again (Sideloadly can also refresh it for you over Wi-Fi) and your data stays, as long as you don't delete the app first. If you install it with [AltStore](https://altstore.io) instead, AltStore refreshes it over Wi-Fi. A paid Apple Developer account ($99 a year) makes a build last a year and lets you use TestFlight.

The iPhone app keeps its own data, separate from the web app. Sign in to the same account in both to share one history, or use Save backup in one and Load backup in the other.

To build it yourself on a Mac with Xcode:

```sh
npm install
npm run ios:sync
npx cap open ios
```

Then pick your iPhone in Xcode, set your Apple ID under Signing & Capabilities, and press Run. A build made this way runs what you built and doesn't update itself; only the Arise.ipa that GitHub builds does.

## Files

```
index.html               page shell (Vite builds it into dist/)
public/privacy.html      the privacy policy page on the website
src/main.ts              entry point: the app, or a shared goal's page for a share link
src/store.ts             saved data: goals, quests, workouts, streaks, XP, body tracking
src/lib/life-check.ts    the life check-in and the daily check-in, and what the coach is told about them
src/lib/goals.ts         what a goal, quest, measure and milestone are; ideas for each area
src/goals-ui.js          goals on screen: today's quests, the Goals tab, the goal editor, Share progress
src/share.ts             sharing a goal: what the page shows, making, updating and stopping links
src/lib/share.ts         share links, the snapshot a friend sees, sealing and fetching it
src/share-view.ts        the page a friend sees (no account, nothing kept on their device)
src/icons.js             the app's icons
src/program.js           the workout plans, exercises, videos, photos, quotes
src/app.js               screens and interactions (Today, workouts, Settings)
src/you.js               the Me tab: about you, your week, your life, what Arise noticed, looking back, check-ins
src/lib/patterns.ts      what goes with your good days, worked out on the device
src/chart.js             line charts
src/ui.js                shared bits: pop-ups, toasts, safe Markdown
src/ai.js                the AI coach: engines, prompts, what it knows about you
src/ai-config.ts         where the private AI lives
src/plan.ts              Arise Private: which plan the account has, and its checkout links
src/plan-ui.js           Arise Private on screen: the plan in Settings, and the button to get it
src/lib/on-device.ts     Chrome's built-in AI model
src/lib/local-ai.ts      your computer's AI: Ollama or LM Studio on the same computer
src/local-ai-ui.js       its card and panel in Settings, AI coach
src/system.js            AI screens and the intro: daily message, chat, plan changes, AI settings
src/reminders.js         reminder texts for notifications and the calendar file
src/web-reminders.ts     the web app's notifications: switch, times, talking to the reminders server
src/reminders-config.ts  where the reminders server lives
src/lib/reminder-texts.ts the reminder texts kept for the service worker, and what a push shows
src/native.js            iPhone app extras: notifications, data file, share sheet
src/calendar-ui.js       the Calendar: month, week, day and list, your events' sheet, calendar files
src/lib/events.ts        your own events: repeats, time zones, reminders, merging two copies
src/lib/events-ics.ts    your events in and out of a .ics file
src/account.ts           accounts and their encryption keys
src/sync.ts              encrypted sync, and the Account panel
src/lib/merge.ts         combining two devices' changes
src/firebase-config.js   the Firebase project's config
src/update.ts            automatic updates, the App updates panel and "What's new"
src/native-update.ts     the iPhone app's own updates
scripts/native-bundle.mjs packs each version for the iPhone app's updates
src/changelog.ts         the notes "What's new" shows
src/sw.ts                offline support and reminders (the service worker)
src/lib/pages.ts         the site's pages that aren't the app (the privacy policy)
src/lib/validate.ts      checks every piece of data that comes from a file or the cloud
src/lib/clean.ts         cleans AI plans and text
src/lib/crypto.ts        end-to-end encryption
src/lib/keystore.ts      keeps this device's encryption key
src/styles/, src/assets/ styles and fonts
public/icons/            app icons
worker/ai-proxy/         the private AI proxy (a Cloudflare Worker)
worker/reminders/        the reminders server for the web app (a Cloudflare Worker)
scripts/setup-workers.sh sets up both Workers in one go
scripts/local-ai-mac.sh  sets up Ollama on a Mac for your computer's AI
firestore.rules          database rules: each person can only reach their own data (and shared goals' sealed pages)
docs/                    the QR code above
ios/                     the iPhone app's Xcode project
```

## Credits

- Videos are YouTube tutorials by their creators. Each how-to screen shows the title and links to the original.
- Photos come from [Free Exercise DB](https://github.com/yuhonas/free-exercise-db) (public domain).
- Fonts: Geologica, Bebas Neue, Rajdhani and Cormorant Garamond (SIL Open Font License, `src/assets/fonts/LICENSE.txt`).
- iPhone health: [capacitor-health](https://github.com/Cap-go/capacitor-health) (MPL 2.0).
- Search by meaning and voice notes: [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT).
- AI: [Anthropic TypeScript SDK](https://github.com/anthropics/anthropic-sdk-typescript) (MIT) for Claude. Gemini and OpenAI-format services are called directly.
- Accounts and sync: [Firebase JavaScript SDK](https://github.com/firebase/firebase-js-sdk) (Apache 2.0).
- iPhone app: [Capacitor](https://capacitorjs.com) and its notification, share and file plugins (MIT).

## Licence

Arise is open source under the [GNU AGPL 3.0](../LICENSE) (Copyright 2026 abyyworld). You can use it, read it, change it and share it. If you share a changed version, or run one for other people, you share its code under the same licence. The libraries, fonts and photos listed above keep their own licences.
