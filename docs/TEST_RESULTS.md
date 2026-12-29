# Submission checks

## Installation

Fresh local clone of `620568f`, with no environment files. Node.js 26.13.1 and npm 11.20.0 ran both locked installs successfully. The workflow specifies Node 24. A hosted run of the revised workflow was not performed.

```sh
npm ci --prefix core
npm ci --prefix prototype
npm test --prefix prototype
npm run build --prefix prototype
node prototype/check-build.mjs
npm run dev --prefix prototype -- --port 5281 --strictPort
```

## Browser

An isolated Chrome profile loaded the fresh clone on localhost. The server listened on IPv6 loopback only. The smoke check observed seven successful OpenFreeMap resource responses, the Supabase and navigation offline messages, no route search control, and one explored hex after a simulated 10 m reading. You selected a map pin and sent a Favour. Alex accepted and delivered, You confirmed, and Alex redeemed the IOU. The displayed balance was 10 Connection Points.

## Integration

Earlier local Stage 2 checks ran both migrations and the [Favour](../supabase/tests/favours.sql) and [safety](../supabase/tests/invite_safety.sql) SQL scripts on disposable PostgreSQL 17. Two concurrent confirms produced one credit. Two Chrome profiles exercised the real database through simulated Auth and HTTP endpoints. A WhatsApp user-agent request and a browser preview left the invite unused. Claim, counter, delivery, confirmation, redemption, report, block and deletion passed. The survivor kept 10 points. These checks are separate from npm test. Live Supabase and WhatsApp were not tested.

## Tests

Captured output from the clean clone.

```text

> test
> node --test ../core/*.test.ts *.test.ts

✔ inclusive limits and fractional readings (0.575375ms)
✔ only new, spaced samples confirm the same cell (1.233ms)
✔ moving cells or losing accuracy breaks confirmation (0.221833ms)
✔ provisional readings display without rewards, poor retains last fix (0.060917ms)
✔ precise fixes permit visits and resist provisional replacements until expiry (0.124042ms)
✔ already there, local window inclusive, distance, weak GPS and duplicate readings (8.268ms)
✔ weekly reward at half verified, once only, local Monday clears counts (0.652875ms)
✔ three daily payments even after deletion and reload, next day resets (0.441625ms)
✔ weekly bonuses share the daily cap, including after deleting paid quests (2.270709ms)
✔ self-report at goal can earn only the weekly bonus, selected days only (0.222167ms)
✔ H3 neighbours and boundary at the configured resolution (2.358334ms)
✔ only sorted unique hexes and default progress survive reload (0.997875ms)
✔ gradient stops, monotonicity, accuracy shift and loss of location (10.765416ms)
✔ visible but unvisited fog returns, visits persist without route data or repeat XP (5.892958ms)
✔ 60 km/h at ten-second intervals fills adjacent hexes but never large or stale gaps (12.372916ms)
✔ You sends: every legal and blocked action for both players (1.401458ms)
✔ You sends: one counter, late delivery, confirmation and redemption survive refresh (0.245459ms)
✔ Alex sends: every legal and blocked action for both players (0.29475ms)
✔ Alex sends: one counter, late delivery, confirmation and redemption survive refresh (1.868791ms)
✔ expiry applies to both pending decisions, never to accepted or delivered favours (0.206042ms)
✔ independent balances and IOUs in one journal with no change to map progress (0.152833ms)
✔ required place and a single accepted helper arrival notice for either sender (0.327209ms)
✔ shared free text rejects pasted coordinate pairs (0.315542ms)
✔ provider instructions keep their geometry indices, names and times (1.255958ms)
✔ turns advance without regression and only precise readings arrive (0.328042ms)
✔ only consecutive fresh precise fixes count and retries respect the cooldown (0.146292ms)
✔ drive, take a wrong turn, reroute and arrive with raw exploration intact (21.843375ms)
✔ a road ending 40 m short of the pin does not strand simulated GPS or grant early arrival (0.12925ms)
✔ visit radius is inclusive and a low accuracy fix cannot complete (3.06375ms)
✔ start inside requires a verified departure and return, even across reload (0.404583ms)
✔ deadline is inclusive, expiration final, manual rewards paid once (0.122667ms)
✔ only new hexes since creation count and repeated visits pay nothing (0.179583ms)
✔ old exploration saves load with an empty journal and mission saves preserve hexes (0.100625ms)
✔ expired visit and exploration missions cannot pay on a later reading (0.060291ms)
✔ search requires three characters and biases geocoding toward the player (0.623875ms)
✔ all profiles preview up to three routes without exploring or changing rewards (5.853333ms)
✔ long trips omit alternatives and provider distance errors retry just once (0.558542ms)
✔ empty responses, routing errors, timeouts and rate limits stay distinct (0.292125ms)
✔ duplicate shapes never pad a single option (0.247708ms)
✔ XP and Respect advance a shared level without merging balances (0.353125ms)
✔ each of five badges unlocks at its threshold and never repeats (0.31175ms)
✔ saved unique hexes and earned respect reconstruct all rewards, reset clears them (1.302959ms)
✔ mystery hexes have a qualifying road and a centre in range, excluding explored or restricted areas (6.6335ms)
✔ swap retires the old target and only newly unlocked target IDs pay, once across reloads (0.863167ms)
✔ Explore offers the configured goals and excludes previous discoveries (0.221458ms)
✔ v2 migration retains hexes, XP, Respect, badges, level and legacy quest state (0.411416ms)
✔ visit destination disappears on expiry, completion, deletion or migration of a finished visit (0.109ms)
✔ WhatsApp preview HTTP target carries neither token nor query (0.349916ms)
✔ updates contain only a generic message and a location-free quest entry point (0.064ms)
✔ only the helper sees their confirmed credit and can redeem (0.532041ms)
✔ anonymous auth, RPC payload isolation, preview and restored wallet (14.44975ms)
✔ migration writes v3 before deleting v2, survives failed writes and never resurrects deleted quests (1.799667ms)
✔ theme choice survives reload and inaccessible or unknown preferences default to Classic (0.310917ms)
✔ both palettes supply all colour roles with readable text and route strokes (0.928ms)
✔ theme changes preserve progress and route source in every mode, including session-only changes (0.809083ms)
ℹ tests 55
ℹ suites 0
ℹ pass 55
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 256.731541

```

## Build

```text

> build
> tsc --noEmit && vite build

vite v8.4.6 building client environment for production...
transforming...
✓ 97 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                 0.69 kB │ gzip:   0.39 kB
dist/assets/maplibre-gl-worker-nLUNR9hF.js    506.00 kB
dist/assets/index-B0DWm_0M.css                 95.17 kB │ gzip:  16.07 kB
dist/assets/index-DJfctC9l.js               1,488.51 kB │ gzip: 419.90 kB

[plugin builtin:vite-reporter]
(!) Some chunks are larger than 500 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rolldownOptions.output.codeSplitting to improve chunking: https://rolldown.rs/reference/OutputOptions.codeSplitting
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
✓ built in 195ms
No routing key configured. Checked build for the variable name only.
```
