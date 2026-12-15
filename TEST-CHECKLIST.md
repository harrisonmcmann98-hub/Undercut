# UNDERCUT v3 test checklist

Use a **private window** or a second browser for "new player" tests, and your real phone browser for "existing player" tests. Tick each box.

## Before deploying
- [ ] `backup-pre-v3.sql` exported and saved somewhere safe
- [ ] `pre-migration-report.sql` run; noted how many players will be asked to rename
- [ ] `migration-v3.sql` applied; `usernames` table exists
- [ ] `node --no-warnings tests/v3.test.mjs` shows 0 failed
- [ ] `node --no-warnings tests/frontend-smoke.mjs` shows 0 failed

## New player (private window)
- [ ] First visit shows WELCOME TO UNDERCUT and the name box
- [ ] No way past it: no Play, Practice or Championship buttons visible
- [ ] 2 characters is rejected with a message
- [ ] "Driver" is rejected
- [ ] A name with a space is rejected
- [ ] A valid free name is accepted and the home screen appears
- [ ] Profile button shows the chosen name

## Uniqueness (second browser or second private window)
- [ ] Try the exact same name: rejected as taken
- [ ] Try it in different capitalisation: rejected
- [ ] Try the same name with an underscore added: accepted

## Gameplay (registered player)
- [ ] Official race loads and all 7 prompts work
- [ ] Finish the race: debrief shows, with your driver name
- [ ] 100-point answer still shows as hidden (???)
- [ ] Reload and tap Play: race shows as completed, no second attempt
- [ ] Practice starts and plays; afterwards championship points have NOT changed
- [ ] Yesterday's debrief still shows the revealed 100-point answers (if you played yesterday)

## Existing player (your real phone, same browser you used before)
- [ ] Opens WELCOME BACK (if your old name was "Driver", taken or invalid) with a suggested name where possible
- [ ] If your old name was valid and free, it is suggested pre-filled; confirm it
- [ ] After registering: season points and race history are exactly as before
- [ ] Open DevTools or ask me to check: `undercut:dev` in localStorage is unchanged

## Profile
- [ ] Shows name, team, points, position, races completed
- [ ] Change name to a free one: succeeds
- [ ] Change again immediately: blocked with the date you can change again
- [ ] Change to a taken name: rejected (on a day when the cooldown allows)
- [ ] Save a team code: appears on profile and in the team table
- [ ] An offensive or over-long team code is rejected

## Leaderboards
- [ ] Weekly, monthly and season tables show registered names
- [ ] No row says "Driver"
- [ ] After a rename, the player appears once under the new name
- [ ] Teams table and head-to-head still work

## iPhone Safari
- [ ] Keyboard does not auto-capitalise or auto-correct the name box
- [ ] Registration, race, debrief and profile all fit the screen
- [ ] Private Browsing shows the "browser storage is turned off" message instead of a broken game

## After going live
- [ ] Cloudflare rate-limit rule on `/api/register` and `/api/username` added
- [ ] Check the D1 table: `SELECT COUNT(*) FROM usernames` grows as players return
- [ ] Spot-check that daily points totals match before and after (compare with the pre-migration report)
