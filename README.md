# UNDERCUT: The Daily Grand Prix Quiz (v3)

Free, no sign-up by email or password. One official race per day (UK midnight), unlimited practice, weekly/monthly/season championship, team tables.
Cloudflare Worker + D1 database; the game page is in `public/`.

## What v3 adds: Driver Identity

- Every player must choose a **unique driver name** before official OR practice play.
- Names: 3-14 characters, letters/numbers/underscores, no spaces, case-insensitive unique, reserved and offensive names rejected.
- Uniqueness is enforced by D1 (`usernames.norm` PRIMARY KEY, `COLLATE NOCASE`), not just by JavaScript.
- The anonymous device ID (`undercut:dev` in localStorage) is unchanged. All history stays linked to it.
- Existing players are asked to confirm or choose a name on their next visit. Points, race history and team are never touched.
- New **Driver Profile**: name, team, season points, championship position, races completed, rename and team edit.
- Renames: first rename is free, then one change every 7 days (`RENAME_DAYS` in `src/worker.js`). Capitalisation-only changes are free.

### API changes

| Route | Change |
|---|---|
| `GET /api/me?device=` | New. Registration state, profile, stats, legacy-name suggestion. |
| `POST /api/register` | New. Claims a username (atomic batch). |
| `POST /api/username` | New. Renames (cooldown + uniqueness, atomic batch). |
| `GET /api/today` | Now returns `403 registration_required` for unregistered devices, official **and** practice. Practice must send `device`. |
| `POST /api/check`, `/api/skip`, `/api/submit` | Same 403 gate. |
| `POST /api/profile` | Now sets the **team code only** (validated). Names are never taken from the browser. |
| `POST /api/submit` | No longer accepts a name or team from the client. |
| `GET /api/board` | Names come from `usernames` (falls back to the legacy name; generic names show as "Unregistered"). |
| `GET /api/review` | Adds `driver` (current username). |

No existing table is altered. One new table: `usernames`.

## Deploy v3 safely

Run these from the project folder. **Do the database steps before deploying the new code.** The new table does nothing until v3 code uses it, so v2 keeps running throughout and rollback is trivial.

1. **Back up production D1** (this is your restore point):
   `npx wrangler d1 export undercut --remote --output=backup-pre-v3.sql`
2. **See who will be asked to rename** (read-only):
   `npx wrangler d1 execute undercut --remote --file=pre-migration-report.sql`
3. **Apply the migration** (additive, idempotent, only creates `usernames`):
   `npx wrangler d1 execute undercut --remote --file=migration-v3.sql`
4. **Check it exists:**
   `npx wrangler d1 execute undercut --remote --command "SELECT name FROM sqlite_master WHERE name='usernames'"`
5. **GitHub:** create a branch, then replace/add exactly these files. Leave everything else alone.
   - Replace: `public/index.html`, `src/worker.js`, `schema.sql`, `README.md`
   - Add: `migration-v3.sql`, `pre-migration-report.sql`, `tests/` (optional but recommended)
   - Do **not** change: `src/prompts.js`, `wrangler.toml`, `package.json`, `migration-v2.sql`
   - Open a pull request, then merge.
6. **Cloudflare:** if the repo is connected, merging deploys it. Otherwise run `npx wrangler deploy`.
7. **Smoke test production** with `TEST-CHECKLIST.md` (use a private window for the "new player" test).
8. **Recommended:** add a Cloudflare rate-limiting rule (Security, WAF, Rate limiting rules) on the paths `/api/register` and `/api/username`, for example 10 requests per 10 minutes per IP. This stops scripts claiming names in bulk without adding any sign-in.

### Rollback

Redeploy the previous commit. The `usernames` table can stay; v2 ignores it. If you ever need to start over, restore `backup-pre-v3.sql`. Nothing in v3 modifies existing rows except `players.name`, which is set to the player's chosen username on registration or rename.

## Run the automated tests locally

Needs Node 22+ (uses the built-in `node:sqlite`; no installs):

```
node --no-warnings tests/v3.test.mjs        # Worker + SQLite: 97 checks
node --no-warnings tests/frontend-smoke.mjs # page script + Worker: 20 checks
```

## Existing behaviour (unchanged)

- One official race per device per day, locked server-side in `race_results`.
- Debrief shows your answer, alternatives and potential scores; each prompt has a hidden 100-point answer revealed after UK midnight.
- Practice is unlimited and never touches rarity counts or the championship.
- `www.undercutgame.co.uk` redirects to `undercutgame.co.uk`.

## Known limits

- Identity is still per browser/device. Clearing site data or switching phone creates a new device ID, and the old name stays reserved by the old ID. A recovery code (shown once, restores the same ID on a new device) is the natural next step.
- The offensive-name filter is a compact built-in list. Extend `BAD_SUB` / `BAD_WORD` in `src/worker.js` as needed.
- The leaderboard endpoint returns all players; move totals server-side once the player count grows.

---

## Version history

- **V3:** unique driver identities.
- **V4:** 21 circuits in rotation, with verified track and general questions.
- **V5:** 101 verified general questions, and pole and podium questions for Jeddah, Baku, Austin and Yas Marina.
- **V7:** ☕ tip jar button (Ko-fi) on the home screen and after each race, plus an optional sponsor slot. Front end only: replace `public/index.html`, no database change.
- **V6:** daily streaks, a Share result button (native share sheet on phones), and recovery codes to restore a driver on a new device. Needs `migration-v6.sql` first.

## Content update V4 and V5 (details)

**Files changed in V4:** `src/prompts.js`, `src/worker.js`, `public/index.html`. V5 changes `src/prompts.js` only. No database change is needed.

- **Circuits.** All 21 circuits are in rotation: Monaco, Silverstone, Monza, Spa, Suzuka, Interlagos, Marina Bay, Albert Park, Hungaroring, Red Bull Ring, Zandvoort, Barcelona-Catalunya, Baku, Montréal, Austin, Mexico City, Yas Marina, Bahrain, Jeddah, Shanghai and Imola. Each runs about every three weeks.
- **Questions.** There are 320 live (verified) questions: 219 track questions and 101 general ones. Most circuits have 10 or more. Short-history circuits (Jeddah, Baku, Austin, Yas Marina) have 12 to 16, using pole-sitter and podium questions. Hungary (8), Austria (8) and Zandvoort (6), plus Silverstone (9), are a little short and can be topped up with pole and podium questions later. General questions cover all-time win counts, first wins by decade and by Grand Prix, nationalities, constructors' titles, poles, and drivers who won at several Grands Prix. The 39 older questions without `v:1` are still not served.
- **How they were checked.** Every new question is generated from full tables taken from Wikipedia (winners, all-time wins, poles, race-by-race podiums), with 2026 results from ESPN and the F1 and The Race qualifying reports. Race pages were checked against the winners tables for consistency. Only the circuit's own venue is counted, so Fuji, Jacarepaguá, Adelaide, Zolder and Nivelles wins are left out of those circuits' questions.
- **Start date.** New questions carry `s:"2026-12-17"`, so they go live on that date. The worker now only uses a question on or after its start date, so today's race and past debriefs do not change. The old days replay exactly as before (checked for 2 and a half months of dates).
- **Pending checks.** Percentages for new answers are starting estimates. They blend with real player counts as the game is played.
- **Not covered.** Bahrain 2026 (run in Malaysia) and Jeddah 2026 (cancelled) have no winners and are excluded.
- **Judgement calls.** The Wikipedia all-time lists were out of date for late 2026, so win counts were adjusted using ESPN's 2026 results (for example Antonelli 10, Verstappen 76). Pole and fastest-lap questions for 2026 are only used where the 2026 result is known. Austin 2023 uses the official classification after the disqualifications. Indianapolis 500 'wins' that Wikipedia counts for 1950 to 1960 are excluded.

## V6: streaks, sharing, recovery codes

**Deploy order matters.** 1) Run `migration-v6.sql` in the Cloudflare D1 console (it only adds two tables). 2) Upload `src/worker.js`, `public/index.html`, `schema.sql`, and `tests/v6.test.mjs` to GitHub (same folders, same names). 3) Add a rate-limit rule for path `/api/recovery/restore` (10 requests per 10 seconds per IP, Block). The server also limits itself to 12 attempts an hour per IP.

- **Streaks:** consecutive days with an official race. Alive if you raced today or yesterday. Shown on the home screen and your Driver profile (current and best).
- **Share result:** opens the phone share sheet; falls back to copying. Includes the site link and your streak (when over 1 day).
- **Recovery code:** Driver profile, "Create a recovery code". 10 characters, shown once, stored hashed. Creating a new one cancels the old. On a new device choose "I already have a driver".

Tests: `node --no-warnings tests/v6.test.mjs` (16), plus v3 (97) and frontend-smoke (20).

## V7: tip jar and sponsor slot

Edit the two constants near the top of the page script in `public/index.html`: `TIP_URL` (your Ko-fi link) and `SPONSOR` (`{text:"...",url:"..."}`). Leave `SPONSOR.url` empty and no sponsor shows. Sponsor links are marked `rel="sponsored"`.
