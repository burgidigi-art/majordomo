# Handoff: 00Dojo (formerly Majordomo)

Written 2027-01-01 against `main` at `927bc0c` (2026-11-18, the latest commit). Written for someone who has never
seen the project.

**How to read the evidence labels**

| Label | Meaning |
| --- | --- |
| **[checked]** | Run or read directly while writing this, on Linux with Node 22.24 |
| **[owner]** | The owner reported it working on their Mac in November 2026. Not reproduced here |
| **[mock]** | Covered only by automated tests against stand-ins for the real service |
| **[unverified]** | Nobody has confirmed it, as far as the code, history and notes show |

**Read this first:** the sandbox and the "private work" rules can be bypassed by crew members that run on an API key.
See [7.1](#71-security-problems). Until that is fixed, do not rely on either one for those crew members.

---

## 1. What it is and what it's for

Majordomo is a personal project manager built from AI agents. You talk to **one** agent, the manager. It records what
you want as projects, splits them into tasks, gives each task to a worker agent ("the crew"), checks the results and
reports back. The aim is to avoid juggling many AI chat threads. A web dashboard shows every project, task and agent
live.

It runs on the owner's own computer (a Mac), for one user. It uses AI accounts the owner already has: Claude,
OpenAI/ChatGPT, Gemini, Meta Muse and OpenRouter, in any mix. There is no hosted service behind it.

**Names.** It has been called Majordomo, then Chiba, and is now **00Dojo**. What people see says 00Dojo. The
repository, folder, `bin/majordomo.mjs`, `MAJORDOMO_*` variables and `~/.majordomo` data folder keep the first name on
purpose.

**How it is used.** At last contact (November 2026) the owner was treating it as a hobby project to keep improving, and
using a different product for day-to-day work. The stated goal is to get as close as practical to the Hermes agent and
the Claude app.

**Also in this repository:** `grokbot-model-watch/`, a separate tool that shares no code with 00Dojo. It shows what can
be known about which model is behind each xAI Grok Bot. It has its own README. This document covers it only briefly.

---

## 2. Current state

### Health of the code [checked]

| Check | Result |
| --- | --- |
| `npm ci`, `npm run typecheck`, `npm run build` | Pass |
| `npm test` | 191 tests: 187 passed, 4 skipped because `bubblewrap` was missing. With it installed, all 9 tests in the sandbox file passed |
| Starting the app in demo mode | Starts, and the dashboard page is served |
| `grokbot-model-watch` tests | 234 of 234 pass |
| Open issues; CI; license file | None; none; none |

### Works

| Feature | Evidence |
| --- | --- |
| Manager, projects, tasks, dependencies, helpers, approvals, retries | [checked] by tests with simulated agents |
| Claude subscription (through Claude Code) as the manager | [owner] |
| OpenRouter models as crew (two "flash" models) | [owner] |
| Telegram text messages to and from the manager | [owner] |
| Gmail and Calendar: reading, and saving a draft | [owner] |
| Mac app, and its service that starts at login | [owner], up to commit `36be694` |
| Sandbox on Linux, for direct access to files | [checked]. Has the bypass described in 7.1 |

### Built, but not proven against the real thing

| Feature | Status |
| --- | --- |
| Claude, OpenAI, Gemini and Muse by API key | [mock] |
| ChatGPT subscription (Codex CLI) and Gemini CLI | [unverified]. Written from documentation, never run signed in |
| The manager running on Codex or Gemini CLI | [unverified]. Labelled experimental in the app |
| Telegram voice notes, photos, files and sending files back | [mock] |
| Dictation, voice mode, skills, plugin tools and plugin sign-in, GitHub trending, Mac notifications | Tests exist. No record here of a real-world trial: they were built in a separate conversation whose notes were not available |
| Private work (`2267eb4`) and the sandbox (`927bc0c`) **on a Mac** | [unverified]. Merged on 2026-11-18. The owner was given steps to update and check, and no result was reported |

### Half-done or missing

- **No backups.** The database, memory and sign-ins exist in one folder on one computer.
- **No always-on mode.** Everything stops when the computer sleeps or is logged out.
- **Uneven sandboxing.** Gemini CLI workers are not sandboxed at all. Codex uses its own separate setting.
- **Email and plugin tools may not work from Codex or Gemini CLI.** The wiring exists but has never been run. The
  README contradicts itself on this: one passage says those agents lack the email tools, but the code provides them.
- **Plugins:** the older SSE connection type is not supported.
- **Files cannot be attached from the dashboard,** only from Telegram.

### Broken

- The sandbox and private-work bypass: 7.1, items 1 and 2.
- No other broken feature was found. That is a statement about what was tested, not a guarantee.

---

## 3. Architecture and key files

One Node process serves everything. It is TypeScript run directly with `tsx`; only the dashboard has a build step.

```
 Dashboard (React) ──HTTP + live event stream──┐
 Telegram bot ─────────long polling────────────┤
                                               ▼
                                     server/orchestrator.ts
                        projects · tasks · scheduling · approvals · reminders
                                               │
                                     server/agents/runner.ts
                               one inbox and one loop per agent
                         ┌─────────────────────┴─────────────────────┐
              API-key accounts                            Subscription accounts
      server/llm/* + server/tools/worker.ts                server/agents/cli.ts
      (00Dojo runs the loop and the tools)      (runs claude / codex / gemini headless;
                                                 they reach 00Dojo's tools through /mcp)
                                               │
                                 SQLite + files in ~/.majordomo
```

**What happens to a message**

1. The dashboard or Telegram calls `orch.chat()`. The manager receives the text plus a `<context>` block: time, crew,
   memory and projects.
2. The manager calls `create_project` and `create_tasks`. `tick()` starts tasks that are ready, up to the limit on
   agents working at once (default 4).
3. Each worker runs in its project's workspace folder. It can report progress, ask the manager a question, or hand
   parts to helper agents.
4. Results return to the manager as batched `<event>` blocks. It starts more work or reports to the user.

**Server (`server/`)**

| File | What it does |
| --- | --- |
| `index.ts` | Start-up. Takes the port **before** starting work, so a second copy cannot disrupt the first |
| `orchestrator.ts` | The centre of the system. Start reading here |
| `agents/runner.ts` | Agent loop: inbox, tool calls, summarising long conversations |
| `agents/cli.ts` | Starts Claude Code, Codex and Gemini CLI and reads their output |
| `agents/prompts.ts` | Instructions given to the manager and workers |
| `llm/` | Model adapters: `anthropic.ts`; `openai.ts` (also Gemini, Muse and OpenRouter); `demo.ts` (simulated). Prices are in `index.ts` |
| `tools/` | `pm.ts` (manager), `worker.ts` (shell, files, web), `google.ts` (email and calendar) |
| `settings.ts` | Saved keys, list of account types, finding the command-line programs |
| `db.ts` | Database tables and queries |
| `http.ts` | The API, access checks, and serving the dashboard |
| `mcp.ts` | Gives 00Dojo's tools to agents running in command-line programs |
| `privacy.ts` (and `shared/privacy.ts`) | Rules for who may handle private work |
| `sandbox.ts` | Sandbox rules, and the self-check |
| `google.ts` | The only code that talks to Gmail and Calendar. Refuses send addresses |
| `gateways/telegram.ts`, `gateways/transcribe.ts` | Telegram bot; speech to text |
| `skills.ts`; `plugins.ts`, `plugin-auth.ts`, `mcp-client.ts`, `config-readers.ts` | Skills; plugins |
| `alerts.ts`, `usage.ts`, `limits.ts`, `trending.ts`, `speech.ts`, `inbox.ts`, `bus.ts` | Notifications, token counts, plan limits, GitHub trending, read-aloud, received files, live updates |

**Everything else**

| Path | What it is |
| --- | --- |
| `web/src/` | Dashboard. `App.tsx` is the frame, `store.ts` the state, `components/` the pages |
| `shared/types.ts` | Types used by both server and dashboard |
| `bin/majordomo.mjs`, `bin/build-check.mjs` | Launcher. Rebuilds the dashboard when its source changed |
| `bin/mac-app.mjs`, `bin/install-app.mjs` | Mac app and login service |
| `bin/icon.mjs`, `bin/set-icon.mjs` | Personal icon, stored outside the repository |
| `server/test/` | Tests, one file per area |

**Data (`~/.majordomo`)**

| Path | Contents |
| --- | --- |
| `majordomo.db` | Projects, tasks, transcripts, memory, settings |
| `secrets.json` | API keys, Telegram token, Google and plugin sign-ins. **Plain text**, readable only by the user's account |
| `workspaces/` | One folder per project, unless a project points at an existing folder |
| `inbox/`, `icon/`, `skills/`, `logs/server.log` | Received files, personal icon, added skills, Mac service log |

---

## 4. Set up, run and test

**Requirements**

- macOS or Linux (WSL is stated but [unverified]).
- Node 20.11 or newer. **Use 22.12 or newer**: the sandbox needs it and is on by default, so on older versions
  API-key agents' commands are refused.
- On Linux, `bubblewrap`: `sudo apt-get install bubblewrap`.

**Install**

```bash
git clone https://github.com/burgidigi-art/majordomo.git ~/majordomo
```

```bash
cd ~/majordomo
```

```bash
npm install
```

**Try it with simulated agents.** No accounts needed, and the separate data folder keeps real data untouched:

```bash
MAJORDOMO_HOME=/tmp/dojo-demo npm run demo
```

If 00Dojo is already running on this computer, add `MAJORDOMO_PORT=4400` in front and open that port instead.

**Run it for real,** then open <http://localhost:4317>:

```bash
npm start
```

**As a Mac app** that starts at login:

```bash
npm run install-app
```

- To update: `git pull`, then `npm run install-app`. It installs new packages and restarts the service.
- `npm start` refuses to run while the app's service is running. That is intended.
- To remove the app and keep the data: `npm run uninstall-app`.

**First-time setup in the dashboard**

1. **Accounts:** connect one, press **Check sign-in** or **Test**, then **Use for manager & crew**.
2. **Crew:** add members, and check each one's **Private: yes/no**.
3. **Phone** and **Email:** optional. The README has the steps, with the correction in 7.2 for Google.
4. **How agents work → Check the sandbox.**

**Development and tests**

```bash
npm run dev
```

This serves the API on port 4317 and a live-reloading dashboard on port 5173.

```bash
npm test
```

```bash
npm run typecheck
```

One test file:

```bash
npx tsx --test server/test/privacy.test.ts
```

- Tests use temporary data folders and local stand-ins. They need no accounts.
- Look at the **skipped** count. Sandbox tests skip themselves when the sandbox cannot run.
- `npm test` does not include Model Watch. Run `npm test` in `grokbot-model-watch/companion`.

---

## 5. Accounts, services and environment variables

Names only. Nothing is required for demo mode. Real use needs **at least one** AI account.

| Service | Needed for | How it connects |
| --- | --- | --- |
| Claude subscription | Manager or crew | Claude Code installed and signed in |
| Anthropic, OpenAI, Gemini, Meta Muse, OpenRouter | Manager or crew, billed per use | API key |
| ChatGPT or Gemini subscription | Crew | Codex CLI or Gemini CLI installed and signed in |
| Telegram bot (from @BotFather) | Using it from a phone | Bot token, then a one-time pairing link |
| Google Cloud project | Gmail and Calendar | The owner's own OAuth client, type "Desktop app" |
| OpenAI or Gemini key, or a local program | Transcribing speech | OpenAI also provides the better read-aloud voices |
| GitHub | Trending list, skill search | No account |

**In use by the owner at last report [owner]:** Claude subscription, OpenRouter, Telegram, Google.

**Keys** can be saved in the dashboard or set as variables. A saved key wins.

| Variable | For |
| --- | --- |
| `ANTHROPIC_API_KEY` | Anthropic |
| `OPENAI_API_KEY` | OpenAI |
| `GEMINI_API_KEY` or `GOOGLE_API_KEY` | Gemini |
| `MODEL_API_KEY` or `META_API_KEY` | Meta Muse |
| `OPENROUTER_API_KEY` | OpenRouter |
| `TELEGRAM_BOT_TOKEN` | Telegram |

**Settings**

| Variable | For |
| --- | --- |
| `MAJORDOMO_HOME` | Data folder (default `~/.majordomo`) |
| `MAJORDOMO_PORT` (or `PORT`) | Port (default 4317) |
| `MAJORDOMO_HOST`, `MAJORDOMO_TOKEN` | Access from other devices. A token is required for any address that is not local |
| `MAJORDOMO_SANDBOX` | `off` disables the sandbox regardless of Settings |
| `MAJORDOMO_DEMO` | `1` uses simulated agents |
| `MAJORDOMO_CLAUDE_BIN`, `MAJORDOMO_CODEX_BIN`, `MAJORDOMO_GEMINI_BIN` | Location of a command-line program |
| `MAJORDOMO_NO_TRENDING` | Stops the scheduled GitHub trending fetch |

**For tests or unusual setups:** `MAJORDOMO_DEMO_SPEED`, `MAJORDOMO_ALBUM_WAIT_MS`, `OPENAI_BASE_URL`, `MUSE_BASE_URL`,
`GEMINI_BASE_URL` (transcription only), `TELEGRAM_API_BASE`, `GOOGLE_AUTH_BASE`, `GOOGLE_TOKEN_BASE`, `GOOGLE_API_BASE`.

**The Mac service does not see variables set in a Terminal.** The installer carries over only `MAJORDOMO_HOME`,
`MAJORDOMO_PORT` and the three `_BIN` variables. Save keys in the dashboard. `MAJORDOMO_SANDBOX`, `MAJORDOMO_HOST` and
`MAJORDOMO_TOKEN` have no effect on the service.

---

## 6. Decisions and why

| Decision | Why |
| --- | --- |
| One manager in front of a crew | The original request: stop managing many threads |
| Runs locally, for one user | Keeps projects, keys and files on the owner's computer, with no server to run |
| Drive the vendors' command-line programs for subscriptions | Lets existing flat-rate plans be used. 00Dojo never handles those logins. The cost: a change in their output format can break it |
| Check that a program really is Claude Code before using it | On the owner's Mac, the `claude` command opens Hermes instead |
| Wake the manager with batched events | Three tasks finishing together cause one reply, not three |
| Keep instructions fixed and send changing facts in messages | Keeps the providers' prompt caching effective |
| Gmail is read and draft only | The owner's explicit requirement. Google has no drafts-only permission, so 00Dojo enforces it: no send tool, and send addresses are refused |
| The owner registers their own Google app | No shared app that would need Google's review |
| Telegram uses polling and one-time pairing | No public address needed, and strangers cannot reach the manager |
| Mac app is a launcher, not a packaged app | Updates stay a `git pull`, with no Apple developer fee. A native app was deferred, not rejected |
| Kept old internal names after renaming | Renaming folders and variables would break the existing install |
| Personal icon stays out of the repository | The repository is public and the owner asked for it. Do not commit personal images |
| Private work is enforced by code | An instruction to a model is not a guarantee |
| Crew count as trusted only on the manager's own company's models | The manager already sees everything; any other company is a new recipient |
| Use Anthropic's sandbox runtime rather than writing one | It is what Claude Code uses, and a Mac was not available for testing |
| If the sandbox cannot start, refuse the command | Silently running unprotected would be worse |
| Repository skills start switched off | They are instructions written by strangers |

---

## 7. Known issues and gotchas

### 7.1 Security problems

**1. API-key agents can get around the sandbox and the private-work rules. [checked]**
The sandbox leaves the network open, and the local API accepts any request from the same computer without a login. On
Linux, a sandboxed command was able to:

- read a file in a *private* project that it could not open directly;
- mark that project as not private;
- switch the sandbox off.

Who is affected:

- **Crew on API keys, including OpenRouter.** macOS should behave the same, because network access is left open there
  too, but that was not tested.
- **Claude Code crew were not,** in a test on Linux with Claude Code 2.1.358: both a shell command and a page fetch
  failed to reach the API.
- **Codex and Gemini CLI** were not tested. Assume they are affected.

The README and the Settings page both describe API-key agents as fully held in. That is wrong until this is fixed.
Meanwhile, set **Shell commands** to **Ask me before each command**, or keep sensitive work off API-key crew.

**2. A finished agent can still be messaged after its project becomes private. [checked]**
Making a project private stops running tasks. But the manager can still send a follow-up to a *finished* task held by a
crew member who is not cleared, and it is delivered. `messageTask` in `orchestrator.ts` checks clearance only while the
manager has email open.

**3. Smaller gaps**

- Projects' scratch folders under the system temp folder can be read by other projects' agents. [checked]
- Commands inherit the server's environment variables, so a key set as a variable is visible to API-key agents.
  [checked] Keys saved in the dashboard are not exposed this way.
- Plugins are not covered by the private-work rules. Any crew member can use any plugin that is switched on.
- `npm audit` reports 3 high and 1 low advisories. All three high ones come in through the sandbox runtime. npm offers
  fixes for `node-forge` and `hono`, but none for the runtime's copy of `zod`. Whether 00Dojo is exploitable through
  them was not assessed. [checked]

### 7.2 Setup traps

- **Google setup in the README and the app is incomplete.** Publishing the Google app also required a home page and a
  privacy policy link on the Branding page. Without publishing, Google ends the sign-in every 7 days. [owner]
- **Leave Google's "Use this client for an AI-powered agent" box unticked.** That is how the working setup was made.
- **Work from the git checkout, not a ZIP download.** A ZIP cannot be updated, and one caused confusion before.
- **Keep the folder out of iCloud** (Desktop and Documents, if synced). The Mac service crashes with
  `Unknown system error -11`.
- **Do not move the folder** without running `npm run install-app` again.

### 7.3 Behaviour to expect

- A restart marks running tasks **interrupted**. They can be retried but do not resume by themselves.
- Moving the manager between a subscription and an API key starts a new conversation. Projects and memory remain.
- Claude Code crew can reach only a fixed list of package and code sites from the shell (`COMMAND_HOSTS` in
  `sandbox.ts`).
- "Ask before each command" cannot prompt for command-line agents, so they are limited to reading and editing files.
- Transcripts and received files are never cleaned up automatically.
- Everything an agent reads goes to the company that runs its model.

### 7.4 Maintenance

- **Two conversations have worked on this repository at once** and drifted apart, which once left the Mac on a
  different version from `main`. Everything is now on `main`. Start from there.
- **Old branches:** 14 remain besides `main`. All but one are fully contained in it. The exception,
  `claude/wonderful-sagan-ipqapu`, has one commit whose contents match one already on `main`, so nothing unique would
  be lost by deleting it. [checked]
- **The README is out of date in places:** its Status table does not reflect the owner's live use, and it was written
  partly before the sandbox.
- **Claude prices are written into `llm/index.ts`** and were not checked against current pricing.
- **Mac app tests use stand-ins for the macOS commands.** Real changes to `bin/mac-app.mjs` need checking on a Mac.
- **Model Watch has never run against a live Cursor account,** according to its commit message.

---

## 8. Next steps, in priority order

Items 1 to 3 are this document's recommendation, based on the problems found. Items 4 to 8 were already suggested to the
owner, who has not chosen among them. Nothing here is committed to.

1. **Close the local API hole (7.1, item 1).** Require a secret for every API request that agents cannot obtain, and
   keep agents' commands from reaching 00Dojo's port. Add a test that tries the bypass from inside the sandbox.
2. **Check clearance on every message (7.1, item 2),** and fix the scratch folder and environment variable gaps.
3. **Confirm the November updates on the Mac.** Check the Node version, run **Check the sandbox**, and try giving a
   private project's task to an OpenRouter crew member. Then correct the README and the Settings wording.
4. **Automatic backups** of `~/.majordomo`. Use SQLite's own backup method: the database keeps recent changes in a
   second file, so copying one file can miss data. Decide how to protect `secrets.json` in the copies.
5. **Better memory:** let the manager search past conversations and finished projects.
6. **Always-on:** run on a small server. Do item 1 first, because that exposes the API to a network.
7. **Extend the private-work rules to plugins.**
8. **Housekeeping:** correct the Google setup steps, review the dependency advisories, run tests automatically on
   GitHub, delete old branches, and decide on a license.

---

## Not verified

- Anything on a Mac. This was written on Linux.
- The current state of the owner's installation, accounts and settings.
- Every item marked [owner], [mock] or [unverified] above.
- The Codex and Gemini CLI paths, and every model provider, called for real.
- Who uses Model Watch, if anyone.
