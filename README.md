# Productivity Dashboard

![Today: headline tiles, the day as a timeline with meetings and free blocks, Up next, Working on, your list and what needs you](assets/today.png)

<sub>Screenshots are from the [browser demo](#browser-demo-and-end-to-end-tests) with made-up data (hence the demo's notification button at the bottom right). Each feature section below has its own.</sub>

A personal, local-first **desktop app** that brings work from **GitHub**, **Jira Cloud**, **Gmail**, **Google Calendar**, **Outlook** (mail and calendar, Microsoft 365 or personal), **Sentry**, **Vercel**, **UptimeRobot** and **Crewmeister** (time tracking) onto one customizable page, plus a unified **My Work** widget. Each source also has its own overview page in the sidebar, with headline numbers, breakdowns and full lists. The **Urgent** view (in the sidebar with a live count, also available as a widget) shows only what needs you soon:

| Source | Urgent when… |
|---|---|
| Google Calendar, Outlook Calendar | a meeting is on now or starts within 2h (≤15 min counts as *right now*), or an invitation for the next 48h is unanswered |
| GitHub | your review is requested (escalated after 24h without activity); one of your ready PRs has changes requested or failing checks; a repo you can write to has an open **critical** Dependabot alert |
| Jira | an issue assigned to you is overdue, due today, or Highest/Blocker/Critical/High priority (overdue issues are found however long ago they were last touched), or a fix version is overdue |
| Gmail | unread inbox mail marked Important from the last 2 days |
| Outlook | unread inbox mail marked high importance from the last 2 days |
| Sentry | an unresolved issue assigned to you or your teams is escalating, regressed or fatal; a new one assigned to you personally |
| UptimeRobot | a monitor is down (*right now*); not while UptimeRobot is still confirming it ("looks down") |

Defaults are in `DEFAULT_ATTENTION_RULES` (`packages/core/src/attention.ts`) and can be changed in **Preferences → Rules**; each integration's rules are in its `attention.ts`.

![Urgent: items grouped into Right now, Today and When you can, each with the reason it is urgent](assets/urgent.png)

Built with Tauri 2 (Rust shell), React, TanStack Router + Query, Tailwind v4, shadcn/ui, Drizzle + SQLite, in an npm workspaces + Turborepo monorepo.

## Download

Get the latest version from [GitHub Releases](https://github.com/faebeee/productivity-dashboard/releases/latest): the `aarch64` DMG for Apple silicon, `x64` for Intel Macs. The app isn't notarized by Apple, so macOS blocks the first launch: right-click the app → **Open**, or run `xattr -dr com.apple.quarantine "/Applications/Productivity Dashboard.app"` once. Later versions are offered in the app (see [Releases and updates](#releases-and-updates)).

Release builds come without built-in OAuth apps unless the repository has them as secrets; enter your own on the Integrations page ([Setting up the OAuth apps](#setting-up-the-oauth-apps)). To build it yourself, see Quick start.

## Quick start

Prerequisites: Node 22+, Rust (stable), and the [Tauri system dependencies](https://tauri.app/start/prerequisites/) for your OS.

```bash
npm install
npm run dev        # starts Vite on 127.0.0.1:3100 and opens the app window
```

Then open **Integrations**, enter the OAuth client for each provider, and click **Connect**. Login happens in your normal browser. A `.env` file is optional (built-in OAuth apps, below). To look around without any accounts, run `npm run demo` instead ([Browser demo](#browser-demo-and-end-to-end-tests)).

`npm run build` builds everything; the installers land under `apps/desktop/src-tauri/target/release/bundle/`.

To install the desktop app on macOS, run `npm run install-app`. It copies the last build into `/Applications` (building first if there is none), and quits and replaces a running copy. Your data stays. Options: `--build` rebuilds first (only the `.app`, no DMG), `--user` installs into `~/Applications`, `--dir <path>` installs elsewhere, `--open` launches it afterwards. Pass them after `--`, e.g. `npm run install-app -- --build --open`.

Built-in OAuth apps: copy `.env.example` to `.env` and fill in `DASHBOARD_<CLIENT>_CLIENT_ID` and `DASHBOARD_<CLIENT>_CLIENT_SECRET` (e.g. `DASHBOARD_GITHUB_CLIENT_ID`; `<CLIENT>` is the OAuth client id: `GITHUB`, `GOOGLE`, `ATLASSIAN`, `SENTRY`, `MICROSOFT`). They're compiled into the build and used unless you save your own OAuth app on the Integrations page; **Use built-in OAuth app** removes yours again. Anyone with the build can extract them, so don't hand builds out with secrets you want to keep private.

The install script signs the app with a self-signed certificate ("Productivity Dashboard Local Signing", created in your login keychain on first run by `apps/desktop/scripts/setup-signing.sh`). Without it, every build gets a new ad-hoc identity and the Keychain stops handing it the encryption keys, so client secrets, LLM keys and tokens look lost after an update. The first time a signed build runs, macOS asks once per key: choose **Always Allow**.

## Contexts

Contexts separate setups, such as **Private** and **Business**, while each provider is connected only once. Switch contexts with the selector at the top of the sidebar, with ⌃1…⌃9 (Ctrl+1…9), or in ⌘K. Manage them in **Preferences → Contexts**.

Each context has its own:

- **Dashboard layout**
- **Integrations it uses:** turn a provider off (e.g. Sentry in Private) and it leaves the sidebar, the widget menu, Urgent, Waiting, Today and the Daily review. Dashboard widgets of a provider that is turned off or not connected aren't shown. They stay in the layout and come back once it's connected and turned on (*Edit layout* says how many are hidden).
- **Provider settings:** GitHub repositories, Jira release statuses, Google/Outlook calendars (Preferences → *integration*).
- **Urgent & Waiting rules**
- **Today list**, plus the Daily review notes and project filter.
- **Local folders** (the Local page and its widgets).

**All contexts** (at the end of the selector, ⌃0) shows every context combined:

- **Providers:** every provider any context uses.
- **Provider settings:** merged. For example, Private's repositories plus Business's. If a context follows *all* repositories, so does the combined view.
- **Today:** the lists of all contexts.
- **Layout:** it has its own dashboard layout.
- **Rules and new items:** it uses the rules of the context you came from. New Today items and setting changes go to that context too, as the settings pages point out.

Connections, OAuth apps, AI keys, appearance, workday hours and done/snoozed items are shared by all contexts. Notifications, the menu bar count and the morning briefing follow the active context.

A new context can copy the settings of an existing one. Your setup from before contexts existed becomes the first context, **Personal**. Contexts are stored with the preferences (`contexts` in `packages/platform/src/preferences.ts`; the model is in `packages/core/src/context.ts`). Layouts are keyed by context id, and Today items carry a `context_id`.

## Plan your day

- **Today** is where the app opens (the Dashboard is at `/dashboard`). It shows:
  - A briefing with headline tiles: meetings, free time left, what's due or overdue, and what's waiting on you.
  - Your day as a timeline: meetings and your time boxes interleaved with free blocks within your workday. Free time left doesn't count planned time.
  - **Up next:** what to do now, by rules: a meeting on now or about to start, the time box planned for now, anything else urgent *right now*, something quick (a review, a reply, an invitation) when your next meeting is less than 30 minutes away, then what's urgent today, what you're working on, your list, and what's urgent *when you can*. **Ask AI** sends the same material (meetings left, time boxes, urgent items, your list, work in progress; the time rounded to the half hour) to your AI provider for a reasoned pick. The rules live in `packages/app/src/app/next-up/next-up.ts`.
  - **Working on:** Jira issues assigned to you in an *In Progress* status (any workflow, any language), most recently updated first. Issues in your release statuses are left out. Other sources can join through `getInProgressItems`.
  - **Your list:** pinned items and quick notes. Unfinished items carry over to the next day.
  - **Time boxes:** the clock icon on a list item plans it into one of today's free blocks (30 minutes to 2 hours, starting on a quarter hour), or from now. Planned items move to the top of your list and into the timeline, and a notification says when one starts. A time box only counts on its day: carried-over items come without it. Typing `@14:00`, `@9`, `@14:00 45m` or `@13 for 1h30` at the end of a note (in the list, quick capture or ⌘K) plans it too; without a length it's 30 minutes.
  - What needs you.
  - **Done so far:** what you did since 00:00 (merged, opened and reviewed PRs, resolved and worked-on issues, commits bundled per branch, a count of sent mail). Meetings stay in the timeline, ticked-off items in your list.
- **Default dashboard:** new users start with a predefined layout (Urgent, reviews and calendar on top; your PRs, Jira issues and Sentry errors below; mail, My Work and Dependabot at the bottom). *Edit layout → Reset layout* brings it back. The preset lives in `packages/app/src/app/catalog.ts` (`defaultDashboard`).
- **Pin anything:** the calendar icon on any row (widgets, Urgent, source pages) adds it to Today.
- **Quick capture:** ⌃⌥Space (Ctrl+Alt+Space) works from anywhere, even with the app in the background. In ⌘K, type and choose *Add “…” to Today*.
- **Done / Snooze** on urgent items: *Done* hides an item until it escalates. *Snooze* hides it for 1h, 3h, until tomorrow morning or next week. Cleared items leave the badge, the menu bar and notifications too; restore them under *Done & snoozed*.
- **Morning briefing notification:** once per day, at the start of your workday.
- **Wrap up your day** (`/wrap-up`, offered on Today from 30 minutes before your workday ends): what you got done, what's still open (tick it off or drop it; the rest carries over), tomorrow's meetings, a box for tomorrow's first thing, and your clock status. A notification reminds you once when the workday ends (not when you've already wrapped up, and not more than 3 hours later). *Finish wrap-up* silences it for the day.
- Workday hours, the briefing, the wrap-up reminder and the shortcut are set in **Preferences**.

## Daily review

**Daily review** (sidebar, right after Today) prepares your standup:

![Daily review: a timeline of what you did, with Today, Blockers, Notes and the standup text beside it](assets/daily-review.png)

- **What you did:** a timeline by day and time, since your last workday (Friday on Mondays) or for the last 24 hours. It covers commits you pushed to any branch, merged, opened and reviewed PRs, resolved and worked-on issues, meetings, sent mail, and items you ticked off on Today.
- **Today:** your open Today items and today's meetings.
- **Blockers:** what you're waiting on others for (from Waiting).
- **Notes:** extra points, kept as a draft for the day.
- **Standup:** a live preview of the text, then **Copy** as Markdown, Slack or plain text.

Pinned items that also show up as activity (e.g. a pinned PR that got merged) are listed once.

**Project filter:** chips above the review list the repos and projects that appear in the period. Pick the ones you need and the timeline, Today, Blockers and the copied standup cover only those, with a `Projects: …` line on top. Meetings, mail and notes have no project; tick *Also show meetings, mail and notes* to keep them. The filter is remembered on this device. Pinned Today items remember their project.

### AI summary

The **AI summary** card turns the review into a short standup update: related work grouped (many commits on one branch become one point), ticket keys and PR numbers kept, your notes included, in the selected Markdown/Slack/plain format. Press **Summarize**, then **Copy**. The rule-based standup below stays as it is.

Summaries are stored (encrypted, kept 14 days), keyed by a hash of exactly what the model would see: provider, model, instructions, the filtered review and your notes. Opening the page again with an unchanged review shows the stored summary **without a new request**. When the review changed (new activity, other notes, another model), the last summary of that period and filter is shown greyed out as outdated, and **Update** asks the model again. Nothing is regenerated automatically, so typing notes costs no tokens.

Choose the provider in **Preferences → AI** (it's used by every AI feature):

| Provider | What you need | Default model |
|---|---|---|
| Ollama (local) | [Ollama](https://ollama.com) running on this computer (`ollama serve`) and the model pulled (`ollama pull <model>`). Nothing leaves your machine. | `llama3.2` |
| Ollama Cloud | An API key from ollama.com | `gpt-oss:120b` |
| Claude | An API key from the Claude Console | `claude-opus-5-5` |
| GitHub Copilot (GitHub Models) | A fine-grained GitHub token with **Models: read**. Requests count against your Copilot plan's model quota. | `openai/gpt-4.1` |

Each provider remembers its own model (leave the field empty for the default) and its API key, stored encrypted like OAuth tokens. **Test** sends a one-line request. Each feature sends only what its page shows: for this summary, the filtered review and your notes (the other features are described below).

Providers are pluggable: an adapter implements `LlmProviderDefinition` (`packages/core/src/llm.ts`) in `packages/app/src/llm/providers/` and is listed in `packages/app/src/llm/registry.ts`; its host goes into the HTTP allowlist (see Security).

### More AI features

They use the same provider and the same storage: a stored result is shown while its input is unchanged, a changed input shows the old result as outdated, and the model is only asked when you press the button.

- **AI triage** (Urgent): a bar above the list offers to triage the items; each row then gets a one-line gist, a next step (Reply, Review, Fix, Decide, Delegate, Later, Ignore) and a reason on hover. Only title, sender, status and tags are sent, no mail bodies. Results are stored per item, so a later run sends only new or changed items (up to 40 per request). Meetings aren't triaged. Answers use each provider's structured-output mode (JSON Schema) and are validated; an invalid answer is retried once. Local models are slower here: a 12B model needs about a minute and a half for a handful of items.
- **AI briefing** (Waiting → Meeting prep): for each meeting listed there (see Waiting), **Prepare** writes what it's probably about, what's open with these people and talking points, from the meeting and its related items, which are sent to the provider.

## Weekly review

**Weekly review** (sidebar, `/review/week`) covers this week or last week, Monday to Sunday:

- **Numbers:** PRs merged, reviews, issues resolved, commits, time in meetings, and focus time (workday blocks of an hour or more without meetings, Monday to Friday, only up to now).
- **Highlights:** what you did, grouped like the standup's *Done*.
- **Output per day** as a small chart, and your **projects**, busiest first.
- **Report:** copy as Markdown, Slack or plain text, with highlights, numbers, and (this week) what's still open and your blockers.
- **AI weekly summary:** with an AI provider, a short status report (highlights, by project, next, blockers) from the same material.

### Weekly reports

Every Friday at 16:00 (**Preferences → General → Weekly report**, where you can change the time or turn it off) the app saves the week's report. Browse them under **Reports** in the sidebar (`/reports`), newest week first, and open one to see its numbers, highlights, what was still open, blockers, output per day and projects, with the report text to copy as Markdown, Slack or plain text.

- **Saved once, never changed:** a report shows the week as it was when it was saved; later activity doesn't touch it. The repository only inserts, and triggers in the database refuse to update or delete a report (`weekly_reports`, migration `0012_weekly_reports.sql`).
- **App closed on Friday afternoon:** the report is saved the next time the app runs, covering the week up to then. Only the latest missed week is caught up.
- **Per context:** each context gets its own report, saved while that context is showing. *All contexts* counts as one too.
- **AI:** nothing is sent to your AI provider for it. If you made an AI weekly summary for that week (on the Weekly review, in Markdown), the report keeps a copy, marked when the week changed after it was written.
- **A source fails:** the app retries for up to 2 hours, then saves the report anyway and names the sources that are missing.
- A notification says when a report was saved and opens it.

Reports are encrypted like the AI summaries. The format is versioned JSON (`packages/app/src/app/weekly-reports/snapshot.ts`), so later versions can still read old reports.

## Trends

**Trends** (sidebar, `/trends`) compares your weeks: PRs merged, reviews, issues resolved, commits, meeting time, focus time and Today items done, over the last 4, 8 or 12 weeks. Each card shows last week against the average of the weeks before (neutral arrows: more meetings isn't better or worse by itself), with a column per week. The running week is drawn dashed and left out of the comparison. *Table* shows every number.

Everything is computed on your computer from the same data as the Daily review: one activity request per source for the whole period and the calendars' events (only events know their length). GitHub and Jira searches read up to 5 pages of 100 per kind (usually one); when a kind reaches 500, the page says that counts may be low. GitHub keeps commit events for 90 days (300 events at most). Sent mail isn't shown: the mail sources report one short page of messages, not a count. The numbers are in `packages/app/src/app/trends/period-stats.ts`.

Next to *Overview*, four sections look closer, over the same 4, 8 or 12 weeks. A source that isn't connected (or is turned off in the context) leaves its part out and says so.

- **Calendar:** when your meetings are (minutes per weekday and hour, average week), your standing meetings and what each costs per week (grouped by the calendar's recurring series, else by a title that comes back at least three times), who you spend meeting time with (meetings of up to 12 people, declines left out), and how broken up your workdays are: focus blocks of an hour or more per week against free time lost in shorter gaps. Only meetings that already happened count; all-day events don't.
- **Pull requests (GitHub):** opened → first review → merged, as medians and per week, PRs merged without anyone else's review, who reviews yours and whose you review, your review turnaround, and size (lines changed) against time to merge, as a scatter and by size bucket. It reads each PR and its reviews (two requests per PR, six at a time), so it looks at the newest 60 merged and 60 reviewed PRs and says when there were more.
- **Delivery:** production deploys per week and the share that failed (Vercel, the projects you follow), median build time (standing in for lead time: Vercel doesn't know when code was written), new Sentry issues per week (first seen in the period), and UptimeRobot outages: downtime per week and the median time to recover.
- **Rhythm:** when you commit (weekday × hour), from your pushed GitHub commits plus the commits in your Local repositories authored with their git email, each counted once, and the share outside your workday; tracked time per week from Crewmeister next to meeting and focus time (three charts, not one with two scales), how far over or under target you are, and commits that are only on this computer (on no remote branch), oldest first.

## AI usage

**AI usage** (sidebar, `/ai-usage`) shows what your AI accounts used, read from each provider's own usage API. It counts everything an account did, from any app or key, not only this app's requests. It's independent of the AI provider the app's features use (Preferences → AI): its accounts have their own read-only keys and their own storage. Connect as many accounts as you like, including several of one provider (e.g. two Claude organizations), with **Connect account**; each key is checked by reading the usage once before it's saved. A card per account shows its periods, what's left of a plan, a chart per UTC day (cost, tokens or requests, whichever the provider reports) and the models. The *AI usage* dashboard widget lists today and the longest period per account.

| Provider | Shows | Needs |
|---|---|---|
| Claude | Tokens (input incl. cache reads and writes), requests and cost per day and model, last 30 days, from the Usage and Cost Analytics API (beta). Usage arrives a few hours late; the card says up to when. | An **Admin API key** (`sk-ant-admin…`), created by an organization admin in the Claude Console. A regular API key can't read usage, and an individual Console account has to set up an organization first. |
| Ollama Cloud | Requests, tokens and their value per day and model, last 30 days, and the plan's credits left (or session and weekly limits on legacy plans). Ollama allows 10 usage requests a minute; each refresh makes 2. | An API key from ollama.com. Local Ollama has no usage to read. |
| GitHub Copilot | Premium requests this month and today, per model, and how many the plan included and what was billed. A model with a multiplier counts more than once per request. | A **classic** personal access token with the `user` scope: GitHub's billing API doesn't take fine-grained tokens. Only for a Copilot plan you pay for yourself: a seat from an organization is billed to it. |

![AI usage: one card each for an Ollama Cloud, a Claude and a GitHub Copilot account, with cost per period, credits left, a daily chart and models](assets/ai-usage.png)

Usage refreshes every 15 minutes while shown, or with the refresh button on a card. Nothing about it is stored except the accounts (name, provider and encrypted key). Adapters implement `AiUsageProviderDefinition` (`packages/core/src/ai-usage.ts`) in `packages/app/src/ai-usage/providers/` and are listed in `packages/app/src/ai-usage/registry.ts`.

## Local

**Local** (sidebar, `/local`) shows the git repositories on this computer. Click **Add folder** and pick a repository, or a folder with repositories in it (like `~/Work`; repositories up to two levels down are found). For each repository:

- **Branch** (or the commit of a detached HEAD), **commits to push and to pull** against its upstream, a *local* mark when it has no upstream, and **stashes**.
- **Uncommitted changes:** files grouped into conflicts, staged, changes and untracked, with lines added and removed. Click a file to see its **diff** against HEAD.
- **Not pushed yet:** the commits on your branch that aren't on its upstream.
- **Recent branches,** with their push/pull state and *upstream gone* for branches whose remote branch was deleted (usually merged).
- Buttons to show it in Finder or open Terminal there (macOS).

Folders belong to the context you add them in (the one you came from in *All contexts*, which shows every context's folders); other contexts don't show them. To use a folder in another context too, add it there as well. *Remove* takes a folder out of this context only (out of every context in *All contexts*); once no context has it, the app forgets it, and git can't read it anymore. Folders added before folders were per context go to the context you're in.

Headline numbers sit on top: repositories, how many have changes, files changed, and commits to push or pull. *Uncommitted or unpushed* hides what's clean. Two dashboard widgets: **Local repositories** (branch and state of each) and **Uncommitted changes** (only repositories with open changes, and their files).

Repositories are read every 30 seconds while shown, and when the window gets focus. Nothing is written to them and nothing leaves your machine.

**How it's read:** `apps/desktop/src-tauri/src/local_folders.rs` keeps the list of folders (`local-folders.json` in the app's config directory) and runs a fixed set of read-only git commands. The webview never names a folder to add: folders come only from the native folder picker, and git only runs in repositories inside them, so injected script can't read other places on disk. git runs without optional locks (it never blocks your own git commands), without fsmonitor hooks, external diff tools or textconv filters, and with a timeout and an output limit. Homebrew's git is used if it's installed, otherwise the system's. Parsing and everything shown is TypeScript (`packages/app/src/features/local-folders/`, `git.ts` for git's output). The demo has made-up repositories (`apps/demo/src/fixtures/local-folders.ts`).

## Digest

**Digest** (sidebar, `/digest`) collects what changed in your tools that isn't urgent: My Work items (mail, ticket and PR updates, review requests, errors) updated since you last marked it read, minus everything Urgent shows. Without a mark it covers the last 24 hours. Items are grouped by source; *Mark all as read* starts over.

A notification sums it up at fixed times (12:00 and 16:00 by default; up to four, in **Preferences → General**): "Digest: 7 updates that can wait", with a count per kind. A time is skipped when the app was closed for more than 2 hours after it, and nothing is sent when nothing is new. Urgent items keep notifying on their own.

## Live

**Live** (sidebar) is a stream of what is happening across your tools, newest on top: new mail, ticket and pull request updates, review requests, errors, security alerts, and what you did yourself (commits, merges, reviews, resolved tickets, sent mail). It covers the last 3 days, grouped by day.

![Live: a stream of review requests, mail, ticket and pull request updates and commits, grouped by day](assets/live.png)

- **Live updates:** the page checks for news every minute while it's open (API responses are cached for about 2 minutes, so news can take up to ~3 minutes). Entries that arrive while you watch slide in on top with a dot. *Pause* stops checking, *Refresh* fetches right away.
- **Clearing:** the × on a row clears that entry, *Clear all* clears everything shown; both offer *Undo* for 10 seconds. An entry is one change of an item, so when a cleared ticket or PR changes again, it comes back as a new entry.
- **Sources:** the feed items of every connected integration (`getFeedItems`, at their last update) plus their activity (`getActivity`). Meetings stay out. Cleared entries are stored in the database by id only (`stream_dismissals`) and forgotten after 14 days.

## Waiting

**Waiting** (sidebar) lists what you're waiting on *others* for, oldest first:

| Source | Shows |
|---|---|
| GitHub | your ready PRs without any review yet |
| Gmail, Outlook | conversations from the last 14 days where your message is still the last one after 2+ days |
| Jira | issues you reported that are still open and unassigned |
| Google Calendar, Outlook Calendar | meetings you organize in the next 7 days with invitees who haven't replied |

![Waiting: PRs without a review, emails without a reply, unassigned issues and meeting prep with related items](assets/waiting.png)

**Meeting prep:** for your next 3 meetings with other people in the next 24 hours (all-day events skipped), it shows related items from the last 14 days (*Meeting prep looks back*, in Preferences → Rules): mail with the attendees (Gmail, Outlook), Jira issues with the ticket keys or distinctive title words of the meeting, and your GitHub PRs mentioning those keys. Integrations contribute through `getWaitingItems` and `getRelatedItems` (which gets the attendees, keys and keywords and uses what it can search by); defaults are in `DEFAULT_WAITING_RULES` (`packages/core/src/waiting.ts`) and can be changed in **Preferences → Rules**.

## Calendars

By default only your **primary** Google calendar (or your default Outlook calendar) is read. To add others (team calendars, calendars shared with you, subscriptions), go to **Preferences → Google Calendar** / **Outlook Calendar** or click **Choose calendars** on the Integrations page, then tick them. Selected calendars feed the agenda, Today, Urgent, Waiting, the Daily review and meeting prep. A meeting that appears on several calendars is shown once. Events on shared calendars that you aren't invited to never count as "yours" (e.g. for pending replies).

This uses a generic `choice-list` setting: an integration declares it in `settings` and serves the options through `loadSettingOptions`, and Preferences renders them as checkboxes.

## Vercel deployments

The Vercel page (and the *Vercel deployments* widget) shows the deployments of the projects you follow: what's building now, the latest production deployment of each project, and recently finished ones (ready, failed, canceled) with branch, commit message, author and build time. Rows open the deployment in Vercel. It refreshes every 30 seconds while shown.

Choose the projects in **Preferences → Vercel** (or **Choose projects** on the Integrations page). They're listed from your personal account and your teams. Select none to follow all of them; then the newest deployments of each account and team are read instead. Up to 20 projects are checked, one request each; projects that fail (removed, no access) are counted as skipped.

**Connecting:** Vercel signs in with a personal access token, not OAuth. Create one in Vercel → Account Settings → Tokens, scoped to the team your projects are in, and paste it on the Integrations page (or in its Guided setup). *Replace token* swaps it, e.g. when it expires. Sign in with Vercel isn't used because its tokens can only read projects and deployments with API permissions Vercel still keeps in private beta.

The token goes straight to the token vault (`vault_stage_token`), which keeps it like an OAuth token and never hands it back. Integrations can opt into this with `tokenAuth` on their backend instead of an OAuth app.

Vercel tokens can't be made read-only, but the vault only sends this one with `GET` requests to `/v2/user`, `/v2/teams`, `/v9/projects` and `/v6/deployments` on `api.vercel.com` (exact paths, so e.g. a project's environment variables stay out of reach).

## UptimeRobot monitors

The UptimeRobot page shows your monitors, down ones first, each with its uptime over the last 24 hours, and the incidents of the past 7 days (ongoing ones first in time, with their reason and how long they lasted). The headline numbers: monitors down now, monitors by status, average uptime of the active ones, and incidents this week. The *UptimeRobot monitors* widget shows the same list on the dashboard. Rows open the monitor in UptimeRobot.

A **down** monitor is an Urgent item (*right now*, "Down for 18 min", with UptimeRobot's reason). "Looks down", which UptimeRobot still confirms, paused and not-yet-checked monitors aren't. Incidents of the last 3 days appear in Live, the digest and My Work ("Checkout API is down", "Docs was down · Resolved after 22 min").

**Connecting:** UptimeRobot uses an API key, not OAuth. In UptimeRobot, open Integrations → API, create a **read-only** API key and paste it on the Integrations page (or in its Guided setup). The app uses API v3 (`api.uptimerobot.com/v3`), where keys are sent as a Bearer token; v2 only takes POST requests, which the token vault never sends. The vault only sends the key with `GET` requests to exactly `/v3/monitors`, `/v3/incidents` and `/v3/user/me`, so single monitors (whose settings can include HTTP credentials) and alert contacts stay out of reach.

**Rate limits:** UptimeRobot's free plan allows 10 requests a minute (paid plans more). Monitor and incident lists are cached for a minute and shared by the page, the widget, Urgent and Live, so the app makes about two requests a minute (one more per 200 monitors). A 429 pauses the integration until `Retry-After`, as with other sources. Monitor responses contain more than the app uses (e.g. a monitor's HTTP password); the app keeps only the fields it shows, but the encrypted HTTP cache stores the raw response like any other.

## Crewmeister time tracking

**Today** starts with a line from Crewmeister: clocked in (since when), on a break, clocked out or not clocked in yet, today's hours against your target, and your overtime balance. It refreshes every minute. Two small dashboard widgets show the same at a glance: *Time tracking*, a counter of today's hours that ticks every second while you're clocked in, with progress toward your target, and *Overtime balance*, green when you're ahead and red when you're behind. The Crewmeister page adds this week's hours, your vacation days left (when Crewmeister reports them for your account) and your upcoming absences.

*Day by day* on the Crewmeister page shows each day of the week: hours worked as a bar, your target as a tick on it, and the difference. Absences show by name (half days next to the hours), weekends only when you worked, and today says *so far* and isn't compared until it's over; the total compares only finished days. The arrows go back to earlier weeks.

**Urgent** reminds you:

- **Not clocked in:** on a working day, 30 minutes after your workday starts (*Preferences → Workday*), until it ends. It doesn't show on public holidays, weekends or approved absences.
- **Still clocked in:** an hour after your workday ends, or after 10 hours of work.
- **Absence requests** from your team that wait for your approval (only approvers see them).

Hours are counted from today's stamps: each one lasts until the next, breaks don't count, and the open stamp runs until now. Crewmeister's own total for the day wins when it's higher.

**Connecting:** Crewmeister has no personal API tokens, so you sign in with your Crewmeister email and password on the Integrations page. The password goes to the token vault (`vault_stage_login`), which POSTs it once to Crewmeister's fixed sign-in endpoint (`api.crewmeister.com/api/v3/auth/user/`) and keeps only the session token it returns. The password is never stored or shown to the webview's code afterwards, and the form clears it either way. Crewmeister's tokens don't expire; if one stops working, use *Sign in again*. If you sign in to Crewmeister with single sign-on, set a password in your Crewmeister profile first. At sign-in the app reads your user id and crew id (needed by every time-tracking query) and keeps them with the connection.

The vault only sends this token with `GET` requests to `api.crewmeister.com` under `/api/v3/timetracking/`, `/api/v3/absencemanager/` and `/api/v3/platform-app/users`. That keeps the sign-in endpoint, token management and everything else out of reach. The app never clocks in or out or changes anything.

## Dependabot alerts

The GitHub page (and the *Dependabot alerts* widget) lists open Dependabot alerts across the repositories you can write to: the 50 most recently pushed, non-archived ones, cached for 10 minutes. It shows counts per severity, then the alerts sorted most severe and longest-open first, with package, advisory, CVE/GHSA id and the fixed version. Repos where Dependabot is off, or whose alerts you can't see, are counted as skipped. GitHub has no single "all my alerts" endpoint for users, so each repo is checked separately. Critical alerts also show up in **Urgent** (*today*); without repository access they are simply left out there.

GitHub scopes are hierarchical: the `repo` scope you already granted includes `security_events`, so no reconnect is needed (see `packages/app/src/integrations/github/scopes.ts`).

## Commits

Your pushed commits appear on the GitHub page ("Your commits", last 7 days, grouped by repo and branch), on Today, in Live and in the Daily review. Activity counts a commit on the day it was written, so a merge or rebase doesn't bring older work back. Clicking one opens its details: message, author, changes, CI checks, files and the pull requests that contain it. Standups condense them per branch: "5 commits to acme/web (feature/cart): Fix rounding".

They come from two sources, which together cover **every branch** of all repos you pushed to (feature branches, `test`, `main`…), private ones included: your GitHub activity events, and, because GitHub drops some of those, the push log (`/repos/{repo}/activity`, filtered to you) of up to 30 repositories: those you can access that were pushed to (by anyone) in the period, most recent first, plus the ones in your events. A push found in both is counted once. Since October 2025 those events no longer list commits, so each push is expanded with the compare API: up to the 100 most recent pushes, six requests at a time, cached for a day since commits never change. A new branch contributes all its commits that aren't on the default branch. Work that reached several branches (a feature branch merged into `test`, then `main`) is listed once, on the branch you pushed it to first. Commits of other people that arrive in your pushes (e.g. merging main) are left out. GitHub keeps events for 90 days (300 at most) and may list them up to a few hours late.

## Sync & rate limits

Every API call goes through one cache in the shared HTTP client (`packages/platform/src/http-cache.ts`), so integrations get it for free:

- **Fresh data is reused.** Each API client declares how long its endpoints stay fresh (`packages/platform/src/cache-ttl.ts`): searches and lists 1–2 min, releases and thread metadata 5–10 min, profiles and organizations a day. Widgets, the feed, Urgent, Waiting and the menu bar all share one fetch, so the UI can refresh every minute cheaply.
- **Concurrent identical requests** share one network call.
- **Revalidation** uses ETag / Last-Modified. A 304 doesn't count against GitHub's rate limit.
- **Rate-limit guard:** remaining/reset headers (GitHub, Sentry), `Retry-After`, and Google's 403 quota errors pause that API until it resets. GitHub's search and core pools are tracked separately. While paused, and when offline, the last cached data is shown instead of an error. The Integrations page and the sidebar show the state ("Synced 2 min ago", "Paused by rate limit until 14:05").
- **Persisted and encrypted** in SQLite, so restarts start warm. Entries older than 7 days are pruned, and an integration's entries are cleared when you connect or disconnect it.
- **Refresh** buttons (dashboard, source pages, ⌘K) mark data stale so they really refetch, still within the rate-limit guard.

## Themes

**Preferences → Appearance** (or ⌘K → "Theme: …") offers seven themes, each with a light and a dark variant:

| Theme | Look |
|---|---|
| Default | neutral and quiet, the original look |
| Technical | monospace (JetBrains Mono), tight corners, faint blueprint grid, terminal green |
| Business | Inter, generous rounding, soft layered surfaces, a calm corporate blue |
| Dot | monochrome with one red signal colour, dot-matrix display type (Doto) for headings and numbers, dotted canvas, chart bars drawn as dots |
| Cyberpunk | neon magenta and cyan on deep violet, Orbitron headings, CRT scanlines, square corners, glowing headings, numbers, buttons and charts |
| Neumorphic | one soft colour for every surface, cards and buttons raised by paired light/dark shadows, inputs and the active page pressed in |
| Glass | frosted, see-through sidebar, cards and menus over a fixed violet/pink/blue gradient |

Themes are token overrides in `packages/ui/src/themes.css` (`:root[data-theme="…"]` plus `.dark`). Components only opt in through `font-display` (headings and big numbers) and `chart-bar` / `meter-fill`. Fonts are bundled (OFL) because the app works offline. The stored mode and theme are applied before first paint. To add a theme, add its id to `APPEARANCE_IDS` (`packages/ui/src/appearance/theme-init.ts`), its tokens to `themes.css` and its preview to `packages/ui/src/appearance/themes.ts`; a test checks the preview colours match the CSS.

## Desktop behaviour

- **Menu bar:** an icon with the urgent count. Its menu lists the urgent items (click to open), plus *Open Urgent*, *Open Dashboard* and *Quit*. The same count shows on the **Dock badge**.
- **Background:** closing the window keeps the app running, so the count and notifications stay live. Click the Dock or menu-bar icon to bring the window back; quit with ⌘Q or from the menu bar. Launching the app a second time focuses the running one.
- **Notifications** when something becomes urgent: once per item, and again if it escalates (e.g. a meeting moving to "starts in 10 min"). More than 3 at once arrive as one summary. Toggle them in **Preferences**.
- **Clicking a notification** opens its page in the app: Urgent, Today, Wrap up or Digest. Buttons act without opening the app: **Snooze 1 hour** and **Done** on an urgent item, **Mark done** on a time box, **Mark as read** on the digest (up to when it was sent). On macOS, two or more buttons sit in the notification's *Options* menu. Only in-app pages can be opened from a notification (`apps/desktop/src/host/notifications.ts`); the buttons are handled in `packages/app/src/app/desktop/notification-actions.ts`.
- **Open at login**: toggle in **Preferences**.
- **⌘K / Ctrl+K** searches pages, urgent items, My Work, Waiting and releases, and runs actions: add a note to Today (time-boxed with `@14:00 45m`), *Up next* suggestions, *Join* the meeting that's on or starts within 15 minutes, snooze everything urgent (or one source) for an hour or until tomorrow, follow up on the oldest thing you're waiting for, and, while you type, tick off items on your list.
- The window remembers its size and position. On macOS, content runs under a transparent title bar.
- **Updates:** the app checks GitHub for a newer release at start and every 6 hours. When there is one, *Update to X.Y.Z* appears in the sidebar; it shows the release notes and **Restart and update** downloads it, checks its signature and restarts. **Preferences → General → Updates** has *Check now*. Builds without an update key (see [Releases and updates](#releases-and-updates)) and `npm run dev` don't offer updates.

Code: native parts are in `apps/desktop/src-tauri/src/desktop.rs` (updates: `tauri-plugin-updater` in `lib.rs`, its adapter in `apps/desktop/src/host/updates.ts`, the UI in `packages/app/src/features/updates/`), the `Host.desktop` port in `packages/platform/src/host.ts`, and its Tauri adapter in `apps/desktop/src/host/desktop.ts`. `packages/app/src/app/desktop/desktop-sync.tsx` mirrors the urgent items to the menu bar, badge and notifications, and the notify rule lives in `packages/app/src/features/attention/alerts.ts`.

## Where data lives

| What | Where |
|---|---|
| SQLite DB (connected accounts without their tokens, OAuth clients, LLM API keys, AI usage accounts and their keys, AI results: summaries, reports, briefings, triage; saved weekly reports; layout, Today list and time boxes, cleared Live entries, cached API responses, and marks: when you last wrapped up, read or got the digest, and which reminders and alerts were sent) | App config dir, e.g. `~/Library/Application Support/local.productivity-dashboard/dashboard.db` |
| OAuth tokens (token vault, AES-256-GCM) | `token-vault` in the same directory, readable by the native process only |
| Key that encrypts client secrets, LLM API keys, AI usage keys, weekly reports and the cache (`token-encryption-key`), and the token vault's key (`token-vault-key`, never handed to the webview) | OS credential store (macOS Keychain, Windows Credential Manager, Linux Secret Service) |

Migrations in `packages/platform/drizzle/` are bundled into the app and applied on startup.

## Setting up the OAuth apps

**Easiest:** on the Integrations page, click **Guided setup** on a source. It walks you through creating the OAuth app step by step, with links, the exact values to paste (copy buttons included) and the redirect URI. Then you enter the credentials and connect. The table below has the same information.

The app uses the desktop OAuth flow from [RFC 8252](https://www.rfc-editor.org/rfc/rfc8252). It opens your system browser, and the provider redirects to a short-lived listener on **`http://127.0.0.1:47390`**. PKCE is used where the provider supports it. Each integration card shows the exact redirect URI to register, with a copy button.

| Integration | Where | Redirect URI | Notes |
|---|---|---|---|
| GitHub | Settings → Developer settings → **OAuth Apps** | `http://127.0.0.1:47390/oauth/github/callback` | Scopes `repo read:user` are requested at login (`repo` includes `security_events`, which Dependabot alerts need). |
| Jira Cloud | [developer.atlassian.com](https://developer.atlassian.com/console/myapps/) → OAuth 2.0 (3LO) | `http://127.0.0.1:47390/oauth/jira/callback` | Must match exactly. Under *Permissions*, add **Jira API** with `read:jira-work` and `read:jira-user`. |
| Gmail + Google Calendar | Google Cloud Console → APIs & Services → enable **Gmail API** and **Google Calendar API** → Credentials → OAuth client of type **Desktop app** | Nothing to register: Desktop clients accept any loopback port | One client is shared by both integrations. Consent screen in *Testing* mode, with yourself as a test user. |
| Outlook + Outlook Calendar | [Microsoft Entra](https://entra.microsoft.com/) → App registrations → *New registration*, account type **any organizational directory and personal Microsoft accounts** → platform **Public client/native (mobile & desktop)** | `http://localhost:47390/oauth/microsoft/callback` | One registration is shared by both integrations, with one redirect URI. Microsoft only accepts `http://localhost` in its portal (the listener still binds 127.0.0.1). No client secret: Microsoft refuses one from desktop apps, so only the client ID is asked for. Read-only Graph scopes `Mail.Read`, `Calendars.Read`, `Calendars.Read.Shared` (+ `User.Read`, `offline_access`). Work accounts may need an admin to grant consent. |
| Sentry (sentry.io, US or EU) | User Settings → API → **Applications** → *Create New Application* | `http://127.0.0.1:47390/oauth/sentry/callback` | Must match exactly. Scopes `org:read project:read event:read` are requested at login. All organizations you're a member of are included (EU orgs via their region host). |

Client secrets are stored encrypted on this device. Desktop apps are "public" OAuth clients, but GitHub, Atlassian, Google and Sentry still require the secret at the token endpoint (Microsoft is the exception: see above).

> The port is fixed in `OAUTH_LOOPBACK_PORT` (`packages/platform/src/services.ts`) because Atlassian matches redirect URIs exactly. If you change it, update the registered URIs.

## Browser demo and end-to-end tests

`npm run demo` serves the whole app in a browser on **http://127.0.0.1:3300** with made-up data, no accounts and no desktop app needed (`apps/demo`). Use it to try a change, take screenshots or show the app. Nothing leaves the page and nothing is stored: the database is SQLite in memory (sql.js), so a reload starts fresh (`?reset` also clears the theme and other browser storage).

What's faked:

- **Connected sources:** GitHub, Jira, Gmail and Google Calendar, with fixed sample data (PRs, issues, mail, a calendar from 12 weeks ago to next week, releases, activity). The other sources show as not connected. Each fixture replaces only the backend's data methods (`apps/demo/src/fixtures/integrations.ts`); everything above them (Urgent rules, Today, reviews, Trends, the ⌘K palette) is the real code.
- **UptimeRobot** is connected too, but runs its real API client: the demo token vault answers `api.uptimerobot.com` requests with sample responses (`apps/demo/src/fixtures/uptimerobot.ts`), so the page and its widget work, one monitor is down and one is being confirmed.
- **Vercel** and **Crewmeister** are connected the same way (`apps/demo/src/fixtures/crewmeister.ts`: clocked in since 8:50 with a lunch break, a vacation day two weeks ago and a week off after Christmas), and GitHub's pull request and review endpoints answer from samples for Trends (`apps/demo/src/fixtures/pr-and-deploys.ts`). The Local repositories answer git queries with made-up commits.
- **AI:** a local Ollama is set as the AI provider and answers with canned text (`apps/demo/src/fixtures/http.ts`).
- **AI usage:** a Claude, an Ollama Cloud and a Copilot account with generated usage.
- **Desktop:** notifications appear in a panel at the bottom right (*Demo · N notifications*), where their buttons and clicks work as in the app. An update to 9.9.0 is always available, and installing it reloads the page.
- **Not faked:** signing in (refused), the dashboard's per-source widgets except UptimeRobot's (they say there's no demo data) and the integrations' own settings.

`npm run e2e` runs the Playwright tests in `apps/demo/e2e/` against the demo: every page loads without errors, notifications, Today capture, ⌘K, AI usage accounts, updates and the code that loads on first use. The first run needs Chromium: `npx playwright install chromium` in `apps/demo`. Pass Playwright options after `--`, e.g. `npm run e2e -- --ui` or `npm run e2e -- today`. `SCREENS=1 npm run e2e -- screens` saves light and dark screenshots of the main pages to `apps/demo/screens/` (not committed). The README's images are in `assets/`; to refresh one, copy the new screenshot over it, keeping the file name.

How it fits together: `apps/demo/src/host/` implements the same `Host` port as the desktop app (sql.js driver, fetch with fixtures, a token vault that refuses, the notification panel), and a Vite plugin in `apps/demo/vite.config.ts` swaps the integration registry for the fixture one. The app itself has no demo code.

## Releases and updates

1. `npm run release -- minor --notes notes.md` bumps the version, runs the checks, commits and tags (see [Scripts](#scripts)).
2. `git push origin main vX.Y.Z`. The tag starts `.github/workflows/release.yml`, which builds the app for Apple silicon and Intel Macs and attaches both, with signed update files and `latest.json`, to a **draft** GitHub release. The notes from step 1 become its text.
3. Check the draft on GitHub and **publish** it. Installed apps then offer the update (they read `releases/latest/download/latest.json`, so only published, non-prerelease releases count).

Every push to `main` and every pull request runs `.github/workflows/ci.yml`: `check`, `test` and the end-to-end tests on Linux, and the Rust tests on macOS.

**One-time setup: the update key.** Updates are signed; the app installs only what its built-in public key verifies. Create the key pair yourself and keep the private key out of the repo:

1. `npm run tauri -w @dashboard/desktop -- signer generate -w ~/.tauri/productivity-dashboard.key`. Choose a password. It writes the private key there and the public key to `~/.tauri/productivity-dashboard.key.pub`.
2. Put the public key (the `.pub` file's content) in `plugins.updater.pubkey` in `apps/desktop/src-tauri/tauri.conf.json` and commit it. Builds with an empty `pubkey` don't offer updates.
3. In the repo's **Settings → Secrets and variables → Actions**, add `TAURI_SIGNING_PRIVATE_KEY` (the private key file's content) and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Optionally add the `DASHBOARD_*` values from your `.env` too, so release builds include your OAuth apps.

Without these secrets, releases are still built, but without update files, so installed apps don't see them. Back up the private key: if it's lost, installed apps can't verify any later update, and you'd reinstall by hand once with a new key.

Good to know:

- The app isn't signed or notarized with an Apple Developer ID, so macOS blocks the first download from GitHub. Open it once with right-click → **Open**, or run `xattr -dr com.apple.quarantine "/Applications/Productivity Dashboard.app"`. Updates installed by the app aren't affected. To sign and notarize, add the `APPLE_*` secrets [tauri-action](https://github.com/tauri-apps/tauri-action) reads and pass them in `release.yml`.
- To build a signed release locally: `export TAURI_SIGNING_PRIVATE_KEY="$(cat ~/.tauri/productivity-dashboard.key)"` (plus `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`), then `npm run tauri -w @dashboard/desktop -- build --config src-tauri/tauri.release.conf.json`. A plain `npm run build` doesn't make update files and needs no key.
- Updates come from `plugins.updater.endpoints` in `tauri.conf.json`. A fork must point it at its own repository.

## Scripts

Run from the repo root; Turborepo runs each task in every workspace that has it, in dependency order, and caches the results.

| | |
|---|---|
| `npm run dev` | Desktop app with hot reload (`tauri dev`) |
| `npm run build` | Desktop release build + installers (`tauri build`) |
| `npm run dev:landing` | The landing page (`apps/landing`) on 127.0.0.1:3200; `npm run build -w @dashboard/landing` writes a static site to `apps/landing/dist`. `npm run screens -w @dashboard/landing` retakes its screenshots from the demo (light and dark, at a fixed Wednesday afternoon) into `apps/landing/public/screens/`; it needs Playwright's Chromium and `cwebp` (`brew install webp`) |
| `npm run dev:ui -w @dashboard/desktop` / `build:ui` | The desktop's Vite only (used by Tauri; it needs the Tauri runtime to work) |
| `npm run install-app` | Install the desktop app into `/Applications` (macOS; see Quick start) |
| `npm run release -- <patch\|minor\|major\|X.Y.Z>` | Bumps the version in all six files that carry it (both `package.json`s, `tauri.conf.json`, `Cargo.toml`, `Cargo.lock`, `package-lock.json`), runs `check` and `test`, commits everything as `X.Y.Z` and tags `vX.Y.Z`. `--notes <file>` adds the changelog to the commit, `--dry-run` only shows what would change, `--no-checks` skips the checks. It never pushes. |
| `npm test` | Vitest unit tests in every workspace (`cd apps/desktop/src-tauri && cargo test` for the Rust side) |
| `npm run demo` | The browser demo with sample data on 127.0.0.1:3300 (see [Browser demo](#browser-demo-and-end-to-end-tests)) |
| `npm run e2e` | Playwright end-to-end tests against the demo; options after `--` |
| `npm run typecheck` | `tsc --noEmit` in every workspace |
| `npm run check` | Biome lint/format check + typecheck |
| `npm run format` | Apply Biome fixes |
| `npm run db:generate` | Generate a migration after editing `packages/platform/src/db/schema.ts` |

Add a dependency to the workspace that uses it, e.g. `npm install date-fns -w @dashboard/app`.

## Architecture

```
packages/                 Shared code, consumed as TypeScript source (no build step)
  core/        @dashboard/core      Domain types and contracts. No I/O, no React runtime.
                                    WorkItem, Result/IntegrationFailure, IntegrationBackend,
                                    IntegrationManifest, WidgetDefinition, OAuthProvider, layout schema
  ui/          @dashboard/ui        Design system: shadcn/ui primitives (components/),
                                    cn() (lib/utils), tokens + themes (styles.css, themes.css),
                                    fonts, appearance (theme store, picker, pre-paint script)
  platform/    @dashboard/platform  Infrastructure behind the Host port: crypto, DB + migrations
                                    (drizzle/), repositories, HTTP client + cache, OAuth (client,
                                    flow), webview URL allowlist, composition root
                                    (services.ts), test doubles (testing/)
    src/host.ts                     The Host port: fetch, database, encryption key, token vault,
                                    browser OAuth, open links, desktop shell + its capabilities
  app/         @dashboard/app       The whole product UI, independent of the shell:
    src/integrations/               One self-contained folder per provider + two registries;
                                    shared/ holds pure rules any calendar or mail provider reuses
    src/components/                 work-item/, release/, calendar/, mail/, item-detail/,
                                    widget-kit/, overview-kit/, source-kit/, plus slots features
                                    fill without importing each other: item-actions/,
                                    item-insight/ (AI triage line), meeting-extras/ (AI briefing)
    src/features/                   dashboard/, feed/, today/, waiting/, activity/, attention/,
                                    releases/, connections/, preferences/, integration-overview/,
                                    stream/ (Live list, cleared entries),
                                    ai-summary/ (LLM calls, stored results, triage, settings),
                                    ai-usage/ (usage accounts, AI usage page and widget)
    src/llm/                        LLM provider adapters (providers/) + registry.ts
    src/ai-usage/                   AI usage provider adapters (providers/) + registry.ts
    src/lib/                        Small shared helpers (time, standup text, source collection)
    src/app/                        Composition: query client, widget catalog, app shell,
                                    command palette, external links, desktop sync, and pages
                                    that combine features: daily-review/, weekly-review/,
                                    trends/, digest/, wrap-up/, next-up/ (Up next),
                                    today/ (Done so far), triage/, meeting-prep/,
                                    stream/ (Live: feed + activity)
    src/routes/                     Code-based TanStack Router routes + route-tree.ts; pages
                                    load on first use (components/lazy/lazy-component.tsx)
    src/router.tsx                  createAppRouter(): the router the shell mounts
apps/
  desktop/     @dashboard/desktop   Tauri shell
    src/main.tsx                    Entry: Tauri host, router, external links
    src/host/                       The Tauri adapter for Host (the only code importing @tauri-apps/*)
    src-tauri/                      Rust: plugins (sql, http, opener, notification, global-shortcut,
                                    autostart, window-state, single-instance, updater, process),
                                    keychain keys,
                                    token vault, OAuth loopback
  demo/        @dashboard/demo      The app in a browser with sample data: a Host on sql.js,
                                    fixtures (src/fixtures/), Playwright tests (e2e/)
  landing/     @dashboard/landing   Static marketing page (Vite + React), built on @dashboard/ui
    src/content.ts                  All copy and facts; sections/ only lay it out
    public/screens/                 App screenshots from the demo (scripts/screens.mjs)
```

**Dependency direction:** `apps → app → (ui, platform) → core`, and inside `@dashboard/app`: `routes → app → features → integrations → components`. Features don't import each other; `app/` combines them (`catalog.ts`, the composed pages) and fills the slots in `components/`. Inside `@dashboard/app`, `#/…` imports point at its own `src/`; other packages are imported by name (`@dashboard/ui/components/button`).

**Shell vs. shared UI:** the desktop app calls `createAppRouter()` from `@dashboard/app/router` and renders the code-based route tree into `index.html`. Its own code is only its `Host` adapter and entry point, so another shell would only need those two. Where a shell can't do something (e.g. no login item), the shared UI reads `Host.desktop.capabilities` instead of forking. Tailwind scans the shared packages through `@source` in their `styles.css`, so apps just import `@dashboard/app/styles.css`.

**Runtime model:** there's no server. Fetchers run in the webview and reach the OS only through `Host`:

- `apps/desktop/src-tauri/src/vault.rs` (the token vault) holds the OAuth tokens. It exchanges codes, refreshes tokens and makes the provider API calls, so the webview never sees a token.
- `plugin-http` gives the LLM providers a fetch without CORS.
- `plugin-sql` provides SQLite.
- `apps/desktop/src-tauri/src/secrets.rs` provides the encryption keys from the OS keychain.
- `apps/desktop/src-tauri/src/oauth_loopback.rs` handles the browser login.

Apart from the token vault, the Rust side stays thin on purpose, so product logic is TypeScript and unit-testable.

**Startup code:** the app starts with the shell, the router and the data layer. Code needed only on some screens loads the first time it's shown, through `lazyComponent()` (`packages/app/src/components/lazy/lazy-component.tsx`): every page except Today, Urgent and Waiting, each integration's overview, detail views and own widgets (set in its `manifest.ts`), the settings sections and the ⌘K palette (fetched once the app is idle, so the first ⌘K is instant). React is a chunk of its own (`apps/desktop/vite.config.ts`). When adding a page or an integration view, load it the same way.

**Data flow (one widget):**
`widget → useQuery(githubQueries.reviewRequests())` → fetcher → `withIntegration()` (checks the OAuth client exists and the account is connected) → `service` → `api/client` (zod-validated HTTP through the token vault, which adds the token and refreshes it if needed) → `mapper` → `WorkItem[]`

**OAuth flow:** `features/connections` → `platform/oauth/oauth-flow.ts`:

1. Generate `state` and a PKCE verifier.
2. `Host.authorizeInBrowser`: Rust binds `127.0.0.1:47390`, opens the browser and returns the redirect URL.
3. Check `state`, then the token vault exchanges the code and keeps the tokens pending.
4. Read the account through the pending tokens; only then commit them in the vault and save the account (a failed reconnect keeps the old connection).

**Security:**

- **OAuth tokens never reach the webview:** the token vault (`apps/desktop/src-tauri/src/vault.rs`) stores them AES-256-GCM encrypted, with its own keychain key that is never handed to the webview. The webview names a connection (`IntegrationContext.connection`); the vault adds the bearer token, refreshes it, and only sends it to that integration's own API hosts and paths (fixed in `vault.rs`, along with the token endpoints). It only makes `GET` requests, ignores `Authorization`/`Cookie` headers from the webview, follows redirects within the same origin only, and never returns a token. So injected script can read through the APIs while the app runs, but can't take the tokens elsewhere or write with them. Tokens of older versions move from SQLite into the vault the first time each integration is used.
- **Other secrets at rest:** OAuth client secrets, LLM API keys, cached API responses and AI results are AES-256-GCM encrypted (random IV per value) with a key held in the OS keychain (`apps/desktop/src-tauri/src/secrets.rs`).
- **Network:** the webview may only call the URLs in `packages/platform/src/http-allowlist.ts` (the LLM providers `api.anthropic.com`, `ollama.com`, `models.github.ai` and a local Ollama on `127.0.0.1:11434`, plus, for AI usage, GitHub's `/user` and `/users/*/settings/billing/*` on `api.github.com`), enforced by `apps/desktop/src-tauri/capabilities/default.json` (a test keeps the two in sync). Provider APIs and token endpoints aren't on that list: only the token vault reaches them. Redirects are checked against the same list (`plugins.http.scopeRedirects`), so an allowed host can't forward a request, or an API key, elsewhere.
- **Window:** a strict CSP (no inline or remote scripts, `object-src 'none'`, `form-action 'none'`, frames only from the app). Links to other sites open in the system browser.
- **OAuth:** random `state` (checked before anything else in the redirect) and PKCE where the provider supports it (Atlassian doesn't). The loopback listener binds to 127.0.0.1 only, for one flow at a time, and closes when the flow ends.
- **Untrusted input in queries:** attendee addresses from calendar invites must be plain addresses before they go into a Gmail or Outlook search; Jira text is quoted and escaped, ticket keys are validated.
- **AI:** each feature sends only what its page shows, only when you press its button. Instructions tell the model to treat emails, issues and meetings as data, not instructions; the answer is shown as plain text and never used to build requests. Prompt injection can still make an answer misleading, so check AI text before you share it.

Known limits: the webview still holds the key for the other secrets above, so LLM API keys and OAuth client secrets can be read by injected script; the OS keychain doesn't separate apps on Windows or Linux; the HTTP cache's lookup keys (request URLs, e.g. search terms) and the Daily review notes (in the webview's local storage) aren't encrypted; encrypted values aren't bound to their row; a local process can end a pending login by calling the loopback URL first.

### Anatomy of an integration

```
integrations/github/
  constants.ts            id, scopes, queries
  api/schemas.ts          zod schemas for the raw provider responses
  api/client.ts           typed HTTP wrapper (injectable fetch)
  mapper.ts               pure: provider payload → WorkItem
  service.ts              use-cases on top of the API
  oauth.ts                OAuth client ref + endpoints (createOAuth2Provider)
  integration.ts          IntegrationBackend implementation
  fetchers.ts             entry points for the UI, return Result<T>
  queries.ts              TanStack Query options
  overview.tsx            the source's sidebar page (built from overview-kit)
  attention.ts            pure rules: what from this source is urgent
  waiting.ts              pure rules: what you're waiting on others for
  insights.ts             activity: what you did in a period (Today, Live, Daily review)
  setup-guide.ts          steps of the Guided setup (creating the OAuth app)
  detail.ts, *-detail-view.tsx  optional in-app detail modal
  manifest.ts             name, icon, widgets, overview
  *.test.ts               mapper + service tests against fixtures
```

### Adding a new integration (e.g. Linear)

1. Copy `packages/app/src/integrations/github/` to `packages/app/src/integrations/linear/` and adapt the files above.
2. Add `linearManifest` to `integrations/registry.ts` and `linearBackend` to `integrations/runtime-registry.ts`.
3. Add its token endpoint and API hosts to `provider()` in `apps/desktop/src-tauri/src/vault.rs` (and a case to its allowlist test).

The desktop app picks it up; nothing in `apps/` changes.

A calendar or mail provider maps into `CalendarEvent` / `EmailDetail` (`packages/core/src/`) and reuses `integrations/shared/` plus `components/calendar` and `components/mail`, as Google and Outlook do. Providers whose integrations share one OAuth app put its config in `packages/platform/src/oauth/` (see `google.ts`, `microsoft.ts`).

Connection handling, the OAuth flow, the credentials form, the feed, the dashboard and the sidebar pick it up through the registries. To give the source its own sidebar page, set `overview` in its manifest; it's served at `/apps/<id>`. To feed the Urgent view, implement `getAttentionItems` on its backend. To open its items in the detail modal instead of the browser, set `details` in its manifest and a `detailRef` on its items. Other optional backend hooks: `getInProgressItems` (Today), `getWaitingItems` (Waiting), `getRelatedItems` (meeting prep), `getActivity` (Today, Live, Daily review), `getAgenda` (calendars) and `getReleases` (the combined Releases widget).

**Detail modal:** clicking a PR, issue, error, email or calendar event (in any list, the Urgent view or ⌘K) opens it in the app. ⌘/Ctrl/Shift/middle-click still opens the browser. Untrusted HTML (email bodies, Jira descriptions and comments) renders in a sandboxed iframe: no scripts, forms or navigation, plus a strict CSP. Remote images in email stay hidden until you click *Show images*, so senders can't track opens. See `packages/app/src/components/item-detail/`.

### Swapping parts

| Replace | Touch only |
|---|---|
| Shell (Tauri → something else) | a new `apps/<shell>/` with a `Host` adapter and an entry that calls `createAppRouter()` |
| OAuth details of a provider | that integration's `oauth.ts` |
| LLM provider (add or change one) | an adapter in `packages/app/src/llm/providers/`, `llm/registry.ts`, and its host in the HTTP allowlist |
| AI usage provider (add or change one) | an adapter in `packages/app/src/ai-usage/providers/`, `ai-usage/registry.ts`, and its URLs in the HTTP allowlist |
| Database (SQLite → other) | `packages/platform/src/db/*`, `repositories/*`, `services.ts` |
| Grid engine (react-grid-layout) | `packages/app/src/features/dashboard/components/dashboard-grid.tsx` |
| Token storage | `apps/desktop/src-tauri/src/vault.rs` behind `Host.tokenVault` |
| Encryption of other secrets | `packages/platform/src/crypto.ts`, `services.ts`, `apps/desktop/src-tauri/src/secrets.rs` |
| A shadcn component | `packages/ui/` (run the shadcn CLI there; `components.json` is set up) |
