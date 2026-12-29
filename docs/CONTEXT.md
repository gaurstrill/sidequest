# Sidequest project context

Sidequest turns everyday movement into an open-world game. A familiar walk can reveal a new street, advance a personal mission and unlock a badge. The map gives players a reason to explore, and the long-term goal is for them to spend more time experiencing the world around them.

This historical snapshot covers the navigation stage. See the [README](../README.md) for current setup and [Real Favours](REAL_FAVOURS.md) for subsequent online changes. [Vision](VISION.md) describes the ambition. [Prototype scope](PROTOTYPE.md) records the original boundaries. The branch has since added navigation.

## What a player can do today

- **Explore a real map.** Foreground browser location reveals nearby scenery through grey fog. Qualifying visits permanently clear resolution-10 H3 hexes on this device. Roads and labels stay readable. Each new hex earns 1 Exploration XP, even if the player crosses it many times.
- **Set personal missions.** Visit a chosen place within 75 m, discover a target number of new hexes, or check off a task manually. Deadlines are optional. Starting inside a visit area requires leaving and returning. Visit and exploration missions award 20 Respect Points each, manual tasks award 5.
- **Track progress.** The profile shows explored hexes, XP, Respect, level and five badges. Players start at level 1 and gain a level every 25 combined XP and Respect. Three badges reward exploration and two reward Respect. The working tree adds two selectable themes. Delete my data resets progress and stops tracking.
- **Navigate in development.** Search for a place, compare up to three distinct route previews for walking, cycling or driving, and follow turn-by-turn guidance with remaining distance and ETA. Weak GPS pauses turns. Arrival requires a precise reading within 30 m. Rerouting requires three consecutive precise off-route readings and a 15-second cooldown. Route alternatives do not yet optimize for discovery.

## How a location reading becomes progress

Visibility and exploration are separate decisions. Seeing a street through the fog does not establish a visit. For example, a 120 m reading can reveal nearby scenery without awarding any XP.

| Reported accuracy | Exploration | Visit mission credit |
| --- | --- | --- |
| Excellent or Good, up to 50 m | Immediate. Consecutive precise fixes can also fill crossed hexes within 10 seconds and 300 m. | Yes, inside the target radius |
| Moderate, over 50 through 100 m | Requires three qualifying readings in the same hex spaced at least five seconds apart | No |
| Low, over 100 through 200 m | Temporary visibility only | No |
| Poor, over 200 m | Retain the last usable view | No |

The app deduplicates unlocked IDs before counting new hexes toward missions. XP derives from the size of the explored set. Guidance uses its own arrival rules, so reaching a navigation destination and completing a mission are separate events.

## Architecture

| Area | Responsibility |
| --- | --- |
| [Core](../core/) | Strict TypeScript game rules with colocated unit tests and no React or browser imports. [cells.ts](../core/cells.ts) owns H3 calls. [grid.config.ts](../core/grid.config.ts) owns resolution, movement limits and fog settings. |
| [Location and map](../prototype/src/main.tsx) | React and Vite coordinate browser geolocation, simulation and MapLibre GL with OpenFreeMap. [fog.ts](../prototype/src/fog.ts) renders a map-anchored canvas below roads and labels. |
| [Missions and profile](../prototype/src/Missions.tsx) | React passes actions to [missions.ts](../core/missions.ts). [progress.ts](../core/progress.ts) calculates levels, badges and rewards and encodes local state. |
| [Navigation](../prototype/src/Navigation.tsx) | [navigation.ts](../core/navigation.ts) handles place lookup and route selection through an injected transport. [guidance.ts](../core/guidance.ts) matches readings to the route and tracks progress. [orsProxy.ts](../prototype/orsProxy.ts) forwards requests to HeiGIT Photon and openrouteservice from the Vite dev server. |

The web prototype is single-player and device-local. There are no accounts, cloud sync, persistent application backend or background tracking. The future mobile app has a reserved location at `/app`. Map tiles, search and routing depend on external services. Search and routing requests can send location data upstream.

### Storage discrepancy

[Project rules](../AGENTS.md) allow only sorted, unique explored IDs and aggregate progress to persist. The current `sidequest.progress.v2` localStorage entry also contains full mission records, including user-selected destination coordinates and optional deadline timestamps. The progress encoder does not save GPS traces, navigation routes or visit order. Mission persistence needs reconciliation with the rule before claiming compliance.

## Where the vision goes next

The [vision](VISION.md) imagines a choice between getting somewhere quickly and taking an **Adventure Route** past interesting places. It also describes nearby discoveries, shared and surprise missions, squads, community challenges, Connection Points, recurring habits, and sponsored local quests with real-world rewards. These are ideas without a committed delivery order. The prototype currently focuses on individual exploration and self-directed goals.

## Run and verify

Use Node 24 as in [CI](../.github/workflows/pull-request.yml). From the repository root, run the following commands.

```sh
npm ci --prefix core
npm ci --prefix prototype
cd prototype
npm test
npm run build
npm run dev
```

Keep servers on localhost. Search and routing require `ORS_API_KEY` in an untracked `prototype/.env.local`. The static build alone does not supply the development proxy. Use the development simulator to exercise GPS accuracy, movement and route deviations with fictional locations. Follow [AGENTS.md](../AGENTS.md) for branch, dependency and privacy rules.
