# Web prototype scope

The web prototype lives in `/prototype`. Section numbers refer to [the vision](VISION.md).

## In scope

- **Fog map** — Show a real map with locked areas in grey. Permanently clear resolution-10 H3 hexes on qualifying visits.
- **Personal missions** — Users create missions only for themselves. They can visit a place, unlock a specified number of new hexes, or manually check off a task. Deadlines are optional.
- **Progression** — Award Exploration XP for discovering new locations and Respect Points for completing missions. Include levels and five badges.
- **Profile** — Show the explored hex count and XP locally. Delete my data resets all progress together.

## Out of scope

1. **Map** — Discovering nearby landmarks, restaurants, cafés, gyms, hidden spots or events. Viewing friends’ unlocked locations, achievements or exploration progress, including controls for sharing that information.
2. **Missions** — Sending missions to others, including private or surprise missions. Accepting challenges, joining community challenges or participating in public quests.
3. **Progression** — Connection Points.
4. **Navigation** — Fastest Route and Adventure Route.
5. **Social** — Friends, squads, shared goals, leaderboards, meetups, social events and celebrating others’ achievements.
6. **Business** — Sponsored missions, map promotions, store rewards or discounts, location-based challenges, events and campaigns.
7. **Habits** — Automatic tracking of gym visits, work arrival, walking or exercise, and recurring habits. Users can still add these activities as manual missions.

### Technical exclusions

Accounts, a backend, cloud sync, background location and the mobile app are out of scope.

## Open questions

- Does progression include ranks separate from levels or achievements beyond the five badges?
- Does the local profile show exploration history and a list of completed missions?
- How should the prototype treat business subscriptions and partnerships?

## Exploration and visibility

The map uses resolution-10 H3 hexes. Excellent and Good fixes explore immediately. Two consecutive precise fixes also explore the hexes crossed between them when the gap is at most 10 seconds and 300 metres. Moderate fixes require three qualifying samples in one hex. Low fixes reveal nearby scenery provisionally. Poor fixes leave the last usable view in place.

Unexplored fog rises from clear within 50 m to 10% at 150 m, 45% at 500 m and 90% from 1 km onward. When the accuracy radius exceeds the clear radius, all stops shift outward by the difference. Without a usable fix, unexplored land has 90% fog. Roads and labels remain visible.

Only exploration counts toward XP and hex missions. Each distinct explored hex gives 1 XP and stays clear after reload. Local progress stores sorted IDs without GPS samples, timestamps or visit order. The first launch with the new storage version starts fresh. Profile → Delete my data clears progress and stops tracking.

In development, enable Simulate GPS and hold an arrow key to walk or drive. A tap sends a position directly. Send reading repeats the current target at the selected accuracy.
