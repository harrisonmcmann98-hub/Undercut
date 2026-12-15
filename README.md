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
