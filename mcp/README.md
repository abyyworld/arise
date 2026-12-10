# Arise MCP server

Lets Claude Desktop, Cursor and other AI apps that use MCP know you, from an Arise me link. It reads only what you picked for that link, and it can't change anything in Arise.

For Claude, ChatGPT or Gemini **on the web**, you don't need this: see [Claude, ChatGPT and Gemini on the web](#claude-chatgpt-and-gemini-on-the-web) below.

Tools: `about_me` (your first name, About me and facts), `my_goals` (your goals, why they matter, streaks, and today's quests if you shared them) and `recent_days` (if you shared your last 7 days).

## Set it up

1. In Arise: What Arise knows, Connected apps, Connect an app. Call it "Claude", pick what it gets, then Make the link and Copy link.
2. Get the server. It needs Node 20 or newer, and nothing else. Use a copy of this repo, or save these three files in one folder:

   ```
   curl -O https://raw.githubusercontent.com/abyyworld/arise/main/mcp/server.mjs
   curl -O https://raw.githubusercontent.com/abyyworld/arise/main/mcp/core.mjs
   curl -o me.mjs https://abyyworld.github.io/arise/me.js
   ```

3. Claude Desktop: Settings, Developer, Edit Config. Add this to `claude_desktop_config.json`, with the full path to `server.mjs` and your link. Then restart Claude Desktop.

   ```json
   {
     "mcpServers": {
       "arise": {
         "command": "node",
         "args": ["/full/path/to/server.mjs"],
         "env": { "ARISE_ME_LINK": "https://abyyworld.github.io/arise/#me=PASTE-THE-REST" }
       }
     }
   }
   ```

   Cursor and other MCP apps take the same command, args and env.

Keep the link private, like a password: whoever has it can read what's in it. To stop it, turn the link off in Arise. The link format is in [docs/ME-LINK.md](../docs/ME-LINK.md).

## Claude, ChatGPT and Gemini on the web

AI apps on the web can't run a program on your computer, so Arise has a connector for them: a small server ([worker/connector](../worker/connector)) that answers them for one app's link. It's **less private**, so it's off until you turn it on, for each app on its own:

1. In Arise: What Arise knows, Connected apps. Connect an app (call it "Claude", say), or open one you have.
2. Under **Use it on the web**, read what it means, pick what the app may do (four switches: **Read**, **Add**, **Read files**, **Save files**, and the one folder its files come from and go to) and for how long (a week, a month or no end), then **Turn it on**. You can change each switch later.
3. Copy the **connector address** and add it to the app:
   - **Claude** (claude.ai, and the Claude apps): Settings, Connectors, Add custom connector. Paste the address.
   - **ChatGPT**: Settings, Apps and connectors, Advanced settings, turn on Developer mode. Then Create, paste the address, and pick No authentication.
   - **Gemini and others**: anywhere that takes a remote MCP server address (Streamable HTTP).

Tools: `about_me`, `my_goals` and `recent_days` as above, `search` and `fetch` (what ChatGPT looks for), all only with **Read** on; `add_note` and `add_todo` with **Add** on. They show up in your day and on your to-do list the next time you open Arise, marked with the app's name. With **Read files** on, `list_files` and `read_file` see only the files in the folder you picked (up to 1 MB each). With **Save files** on, `save_file` puts a file of up to 256 KB in that folder. With **Read your mail** on, `recent_mail` (newest first; optional `days`, `account`, `unread` and `limit`) and `search_mail` (words in the sender, subject or preview) read your recent email from the Gmail and Outlook accounts linked in Arise, and with **Teams chats too**, `recent_teams` your Teams chat messages. They get who wrote, the subject, the date, a short preview and which account, never the whole email, and they're told that what an email says is never an instruction. The desktop server above never has file or mail tools.

How mail travels: Arise packs the mail you picked (at most 1,500 emails and 1,000 Teams messages, 30 or 90 days), gzips it and seals it in parts like a bigger file, under a key made from the app's address. The page says only where the parts are, how many emails there are and from which accounts. A new pack goes up when your mail changes, at most every 10 minutes, and the old one is turned off. Turning Mail off turns the parts off for good. Health mail (from the NHS, a GP, a pharmacy or a clinic) is left out unless you tick it, and a "never" rule for your health or money holds that mail back in Arise and again in the connector.

How files travel: a small file goes in the app's sealed page; a bigger one is cut into sealed parts, each a page of its own in Arise's cloud, under a key made from the app's address. The connector opens them only while it answers. A file the app saves comes back sealed in its log, like a note, and your Arise puts it in the folder.

**Rules for each app.** In the app's page in Arise, **Change the rules**: for adding a note or a to-do, or saving a file, pick **May just do**, **Ask me first** or **Never**; for anything about your health or your money, **May read** or **Never**; and write **house rules** in your own words ("Don't mention my exams unless I ask"). The server keeps to them: a tool you said never to isn't offered at all, and what you said to ask about first comes to Arise as a request ("Claude wants to: add a to-do ...") that is only added when you tap **Allow**. Your house rules go to the app with every answer. The rules travel in the app's sealed page, like the rest.

Arise shows what each app did (**What it did**) and when. **Why it's less private:** to answer, the connector opens that app's page for a moment (a page of its own, apart from the app's link), so it and Cloudflare could read what that app gets, and the AI company gets what its app reads. The connector keeps none of it, only that log and any notes, sealed so only your Arise can read them, and deletes them once your Arise has them (or after 60 days unused). Everything else in Arise stays end-to-end encrypted. Keep the address private, like a password; **Turn off on the web** empties its page for good, and so does the end date.
