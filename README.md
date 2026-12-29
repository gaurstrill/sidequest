# Sidequest

Familiar journeys can become so routine that we stop noticing nearby streets. Sidequest turns a walk into a small exploration game. Reveal the map, set a goal for the week or ask someone for a favour.

## Runner progression

The app opens on **Map**. The action card suggests a next step. **Quests** contains three daily orders, rifts and your personal quests. **Me** shows your rank and progress. New hexes and GPS-verified Arrive completions pay 10 Respect per order. A self-reported routine or indoor task pays 5. Complete all three for another 15. Swap one unfinished order per local day. Midnight refreshes orders without a penalty.

XP, Respect and your Connection Points contribute to your level. Level 1 costs 25 points to finish. Each subsequent level costs 5 more. Ranks E, D, C, B, A and S begin at levels 1, 10, 20, 35, 50 and 75. Existing saves keep their balances and may show a different level. Scout counts explored hexes, Discipline counts Arrive completions and Bond counts confirmed Favours. Older saves can only contribute the Arrive counts they still contain. Power counts closed rifts, including the starter.

Existing progress stays in real play. **Training** has its own local map progress, orders, quests and rewards. **Delete my data** clears both.

## Awakening and rifts

Finish the intro to start GPS. For simulation, choose **Dev → Training**. From 6 am until 9 pm local time, your first reading that meets the hex unlock rules closes a one-time starter rift worth 25 Respect. Training supplies the first reading. Each save gets its own starter. In an existing save this also works on an already explored hex, without repeat XP.

Sidequest checks nearby map tiles automatically for public walkable roads. Open a rift in **Quests** and choose **Show on map**. E covers 300–500 m for 20 Respect, D covers 500–1,000 m for 35, and C covers 1–2 km for 60. Enter the target and explore three new hexes since opening, including the target. The goal drops if the target and its immediate neighbours contain fewer than three unexplored hexes. One successful swap per tier resets that target’s progress.

Road tags and coverage vary. If no eligible road is found, new map tiles are checked as you move. Don't enter private or unsafe areas. From 9 pm to 6 am rifts are hidden and no new ones open. Existing rifts can still receive credit until local midnight, when they expire. Only active target hex IDs and aggregate game state are saved for rifts.

## Run the demo without keys

Use Node.js 24 with npm, a WebGL-capable browser and an internet connection for map tiles. From the repository root, run the following commands.

```sh
npm ci --prefix core
npm ci --prefix prototype
npm run dev --prefix prototype
```

Open the localhost URL Vite prints, normally [http://localhost:5173](http://localhost:5173). No environment file, account or location permission is needed for Training. The development server binds to localhost only. Without keys navigation and online Favours are unavailable. Map picking remains available.

## Try it in a few minutes

1. Choose **Dev → Training** on the map and return to Map. Training uses 10 m accuracy by default. Speed, Send reading and developer accuracy controls are in **Me → Settings**. Tap the map or click **Send reading**. Hold an arrow key to move. Choose walking or driving speed.
2. In **Quests → New quest → Explore**, select three hexes. Visit three new areas. Each new hex clears permanently and earns 1 XP. At 135 m accuracy the marker is approximate and earns nothing. Switch back to 10 m to continue.
3. In **Quests → New quest → Favour**, select a request, pick a nearby point on the map and send. Open the Favour and use **Playing as** to switch to **Alex** and accept. To test the arrival notice, choose **Show on map** as Alex and tap inside the highlighted hex. Return to the Favour.
4. As Alex, mark delivered. Switch to You and confirm. Open the completed Favour in **Done** and switch back to Alex. Check the 10 Connection Points and mark the IOU redeemed. Both players are simulated on this device.
5. Try **Arrive** with a map pin, today’s weekday and a time window covering now. Send a precise fix within 75 m. Weak GPS allows a self-report toward the weekly goal without daily points. Keep the app open for automatic detection.
6. **Me** shows Exploration XP, Respect Points, level, five badges and your IOUs. Open Settings for the Classic/Sunset switch. **Delete my data** clears progress. With online Favours enabled it also deletes the anonymous account and shared IOUs. The other player keeps earned points.

## Test and build

Run in another terminal from the repository root after installation.

```sh
npm test --prefix prototype
npm run build --prefix prototype
node prototype/check-build.mjs
```

The build runs strict TypeScript checks and writes static files to `prototype/dist`. Without a routing key the last command checks only for the credential variable name. The [GitHub workflow](.github/workflows/pull-request.yml) installs both lockfiles, tests and builds on pull requests and pushes to main.

## Preview the Pages build

After building, run `npm run preview --prefix prototype` and open [the demo](http://localhost:4173/sidequest/). GPS starts after the intro and on each subsequent visit. If location is blocked, allow Location in your browser’s site settings and select **Try again**, or enable Training from **Dev**. The You/Alex switch is inside Training Favours. Open **Me → Settings → How to play** and close it with Escape.

The demo ignores integration keys. Training stops GPS, and leaving Training restarts GPS. The temporary Dev shortcut is controlled by `prototype/src/ui.config.ts`. Hosted search stays hidden because the HeiGIT Photon endpoint requires the local keyed proxy. OpenFreeMap receives tile requests for the area on screen.

The [Pages workflow](.github/workflows/pages.yml) runs only by manual dispatch. Select GitHub Actions as the repository's Pages source before the first deployment. Pull requests and pushes do not publish the site.

## Optional services

Create an ignored `prototype/.env.local` only if you want integrations. Restart Vite after changing it. Never commit credentials.

| Variable | Purpose |
| --- | --- |
| `ORS_API_KEY` | Enables nearby search and walking, cycling and driving directions through the local development proxy. Never give it a Vite client prefix. |
| `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` | Set both to enable online Favours. Use only the publishable key. Enable anonymous Auth and apply both migrations in order using the [setup and two-browser guide](docs/REAL_FAVOURS.md). |

## Known limits

- **Live Supabase and WhatsApp are untested.** Local tests used PostgreSQL, simulated Auth and HTTP endpoints, and a simulated WhatsApp preview. Localhost links only work on the same machine. Clearing browser data loses access to an anonymous account.
- The initial map view is Trafalgar Square. Navigation and online Favours are development-only. Route estimates exclude live traffic. Search and directions send locations to the route provider.
- Map tiles require network access. The GPS watcher remains active when the tab is hidden. Browsers and operating systems may suspend updates in the background. Explored hex IDs, active personal destinations and local progress remain on the device. Online Favours share typed text, not GPS traces. Stay on public paths and swap unsafe mystery hexes.
- The production bundle triggers a Vite size warning. No deployment is included.

See the [vision](docs/VISION.md), [prototype scope](docs/PROTOTYPE.md) and [Codex evidence](docs/CODEX_EVIDENCE.md).
