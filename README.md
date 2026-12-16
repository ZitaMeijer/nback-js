# Dragon N-back (spatial N-back, active control for SMART)

A browser-based, dragon-themed **spatial single N-back** training task for children, written in plain JavaScript (no build step). It is based on Jaeggi et al. (2008) and reuses the architecture of the [SMART](https://github.com/JamieCummins/smart-js) web app: username + PIN login, batched data upload, and a Cloudflare Worker + D1 backend. Data are stored in a **separate Worker and database** from SMART.

> **Status:** not formally tested. Before using it with participants, run a full session in debug mode (`?debug`) and check the exported data (see [Checking the data](#checking-the-data)).

## Task 

| Parameter | Value | Setting in `app/config.js` |
|---|---|---|
| Grid | 3 × 3 (9 cells) | `task.cols`, `task.rows`, `task.excludeCentre` |
| Stimulus | A dragon appears in one cell | `app/dragons.js` |
| Responses | **F** = same cell as N back, **J** = different cell (on-screen buttons also work) | `task.keys` |
| Timing | Trial 3000 ms (dragon visible), then 500 ms inter-trial interval | `task.stimulusMs`, `task.itiMs` |
| Stage length | 20 + N trials (the first N are not scored) | `task.scorable` |
| Targets | 30% of scored trials (6 of 20), random positions; non-targets never match the N-back cell | `task.targetShare` |
| Progression | < 3 errors → N + 1; > 5 errors → N − 1; 3–5 errors → repeat | `task.upBelow`, `task.downAbove` |
| Start level | Every session starts at 1-back | `task.startN` |
| Maximum N | 12 | `task.maxN` |
| Session length | 1859 s (about 31 min), as SMART; a stage that has started is always finished | `session.durationSec` |

Further details:
- A missing response counts as an error. Responses are only accepted while the dragon is visible, not during the inter-trial interval.
- There is no feedback per trial in the main training. After each stage, children see their number of errors and whether they move up, repeat or go down.
- **First session only:** instruction pages, then a 1-back and a 2-back practice stage with right/wrong feedback (`task.practiceFeedback`). Practice does not affect progression.
- Each session uses a different dragon (30 in `app/dragons.js`, cycled by number of completed sessions). The background changes with the N-back level (12 backgrounds).

## Repository layout

```
index.html            Entry point for children
admin.html            Admin page (create accounts, export CSV)
app/
  config.js           All task, session and backend settings
  main.js             Session flow (login, instructions, practice, stages, saving)
  dragons.js          Dragons (one per session) and level backgrounds
  engine/             sequence.js (stage generation), level.js (up/down/stay rule)
  ui/                 grid.js (one trial), screens.js (login etc.), diagrams.js (instruction examples)
  data/               Backends: rest.js (server), local.js (browser only), queue.js (batched upload)
  i18n/               nl.js, en.js: all text shown to children
static/               Dragon images, backgrounds, sounds
server/cloudflare/    worker.js, schema.sql, wrangler.toml (the backend)
```

## Run locally

```
npm run serve        # or: python3 -m http.server 8080
```

Open `http://localhost:8080/`. Without a server URL the app runs in **local mode**: accounts, progress and trial data are stored in the browser's `localStorage` (keys starting with `nback.`). Nothing is sent anywhere. Use local mode for testing only, never with participants.

To clear local test data, run this in the browser console (F12):

```js
Object.keys(localStorage).filter(k => k.startsWith('nback.')).forEach(k => localStorage.removeItem(k)); location.reload();
```

### URL parameters

| Parameter | Effect |
|---|---|
| `?lang=en` | Show the English texts (`nl` or `en`) |
| `?debug` | 5-minute session and automatic correct answers, for quick testing |
| `?backend=local` | Force local mode |
| `?api=https://…` | Use this server URL instead of `backend.url` |
| `?study=CODE` | Pre-fill the study code at registration |

Parameters can be combined, e.g. `index.html?lang=en&study=<studycode>`.

## Changing settings

**Language.** The language is set by the link, not stored per account. The default is `language` in `app/config.js` (`'nl'` or `'en'`). For participants who need the other language, give them a link with `?lang=en` (or `?lang=nl`). To add a language, copy `app/i18n/nl.js` to a new file (e.g. `fr.js`), translate it, and add its code to `languages` in `config.js`.

**Texts.** All child-facing text is in `app/i18n/nl.js` and `en.js` (instructions in `instr.pages`, practice in `practice`, stage feedback in `block`, login in `login`, and so on). Keep the placeholders such as `{keyMatch}`, `{keyNo}`, `{dragon}`, `{minutes}`, `{n}`, `{errors}`, `{next}`, `{ex1}` and `{ex2}`.

**Task parameters.** Edit the values in `app/config.js` (see the table above). Set `excludeCentre: true` for 8 positions instead of 9. 

**Dragons and backgrounds.** Edit `app/dragons.js` (names and image paths in `static/`).

## Backend (Cloudflare Worker + D1)

The backend is the SMART worker, adapted for N-back trial data. It needs a Cloudflare account, Node.js, and a terminal.

1. Copy `server/cloudflare` to a folder **outside OneDrive** (OneDrive can make files unreadable to `wrangler`), and run `npm install` and `npx wrangler login`. On Windows PowerShell, use `npm.cmd` and `npx.cmd` if scripts are blocked.
2. Create the database in the EU jurisdiction (this can only be set at creation):
   `npx wrangler d1 create nback --jurisdiction=eu`
   Put the printed `database_id` in `wrangler.toml`. Keep `binding = "DB"`, because the Worker code reads `env.DB`.
3. Create the tables: `npx wrangler d1 execute nback --remote --file=schema.sql`
4. Deploy: `npx wrangler deploy`. This prints the Worker URL (`https://nback-api.<name>.workers.dev`).
5. Set three secrets with `npx wrangler secret put <NAME>`:
   - `AUTH_SECRET`: new random string (≥ 32 characters), different from SMART's.
   - `ADMIN_TOKEN`: new token for `admin.html`, different from SMART's.
   - `STUDY_CODE`: `code=label`, comma-separated for several (e.g. `<studycode>=N-back control`). If you leave it out, anyone with the URL can register.
6. Add your site's origin (e.g. `https://<user>.github.io`) to `ALLOWED_ORIGINS` in `wrangler.toml` if it is not listed, and redeploy.
7. Put the Worker URL in `app/config.js` (`backend.url`) and publish the site. Check that `<Worker URL>/health` returns `{"ok":true,...}`.

Never commit secrets or `.dev.vars`. This repository's `.gitignore` should exclude `node_modules/`, `.wrangler/` and `.dev.vars`.

## Hosting on GitHub Pages

Push the repository, then go to *Settings → Pages* and deploy from branch `main`, folder `/ (root)`. The site is then at `https://<user>.github.io/<repo>/`. Updates appear within a couple of minutes (hard refresh with Ctrl+Shift+R). Child link: `https://<user>.github.io/<repo>/` (optionally with `?study=…` or `?lang=en`).

## Admin page

Open `admin.html`, enter the Worker URL and the admin token, and click *Load participants*.
- **Create accounts** in bulk, one per line: `username,pin,language,stage,study`, e.g. `nb-emma3,1234,nl,1,<studycode>`. (The stage value is not used to set the start level, because sessions always begin at 1-back.)
- **Export** `trials`, `sessions`, `progress` and `users` as CSV, optionally filtered by study code, username or date.

## Data

Trials are uploaded in batches during the session and when it ends. Each row in `trials` contains: `session_id`, `seq`, `n_level`, `block`, `trial_in_block`, `scorable`, `cell` (row × 3 + column), `is_target` (planned), `is_match` (actual: same cell as N back), `response` (`match`, `nomatch` or empty), `correct`, `rt_ms`, `timed_out`, `block_errors` and `level_event` (`up`, `stay`, `down`; last trial of a stage only), plus a `payload` column with the full record as JSON (including `phase`, `dragon`, `col`, `row`, `key`, `expected`, `shownAt`).

- **Practice trials** have `block = 0` (`phase: "practice"` in `payload`). Main-training stages start at `block = 1`.
- Only scored trials have a `correct` value; the first N trials of each stage are not scored.

### Checking the data

Before data collection, run a debug session and verify per stage that 6 scored trials are targets, that no non-target matches the N-back cell, and that `level_event` agrees with `block_errors` (< 3 up, > 5 down, otherwise stay).

## Credits and license

Derived from the SMART web app by Jamie Cummins and colleagues, and licensed under **GPL-3.0** (see `LICENSE`). The task follows Jaeggi, S. M., Buschkuehl, M., Jonides, J., & Perrig, W. J. (2008). Improving fluid intelligence with training on working memory. *PNAS, 105*(19), 6829–6833. Dragon artwork and sounds come from the SMART repository.
