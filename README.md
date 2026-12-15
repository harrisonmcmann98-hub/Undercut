# Undercut: The Daily Grand Prix Quiz

Free, no sign-up, new race every day at midnight UK time. Cloudflare Worker + D1 database; the game page is in `public/`.

## Deploy (about 15 minutes)
1. Install Node, then in this folder: `npm i -D wrangler` and `npx wrangler login`
2. `npx wrangler d1 create undercut` and paste the `database_id` it prints into `wrangler.toml`
3. `npx wrangler d1 execute undercut --remote --file=schema.sql`
4. `npx wrangler deploy`
5. In the Cloudflare dashboard: Workers & Pages > undercut > Settings > Domains, then add your domain.

Local test: `npx wrangler d1 execute undercut --local --file=schema.sql` then `npx wrangler dev`.

## How it works
- `src/prompts.js`: the prompts and answer lists (server only, never sent to players).
- `/api/check`: matches an answer, records it, and scores it from live rarity (starting guess blended with real answer counts).
- `/api/submit`: records the day's championship points. Board, teams and head-to-head are built from this.
- Players are anonymous: a random device ID is kept in the browser.

## Before you go public
- **Add many more prompts.** There are 39 now (22 general, 17 track-specific). Aim for 100+. Track prompts carry `c:<circuit index>` in `prompts.js`.
- **Cheating:** finishing position is reported by the browser. The server checks all 7 answers were played and caps points, but a determined person could fake a result. Add rate limits (Cloudflare rules) and move the race logic server-side if it matters.
- **Name moderation:** driver names are public. Add a profanity filter.
- **Board scaling:** `/api/board` returns everyone. Switch to server-side totals once you have thousands of players.
- **Legal:** privacy policy, no F1 logos or team badges, and check your employer's policy.
