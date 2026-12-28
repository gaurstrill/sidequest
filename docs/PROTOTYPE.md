# Web prototype scope

The web prototype lives in `/prototype`. Section numbers refer to [the vision](VISION.md).

## In scope

- **Fog map** — Show a real map with locked areas in grey. Permanently clear resolution-10 H3 hexes on qualifying visits.
- **Quests** — Explore and Arrive run locally. [Real Favours](REAL_FAVOURS.md) use anonymous Supabase sign-in, private invites, Connection Points and IOUs. Development also supports local simulation.
- **Personal missions** — Users create missions only for themselves. They can visit a place, unlock a specified number of new hexes, or manually check off a task. Deadlines are optional.
- **Progression** — Award Exploration XP for discovering new locations and Respect Points for completing missions. Include levels and five badges.
- **Profile** — Show the explored hex count and XP locally. Delete my data resets all progress together.

## Out of scope

1. **Map** — Discovering nearby landmarks, restaurants, cafés, gyms, hidden spots or events. Viewing friends’ unlocked locations, achievements or exploration progress, including controls for sharing that information.
2. **Missions** — Sending Explore, Arrive or personal missions to other devices. Accepting challenges, joining community challenges or participating in public quests.
3. **Progression** — Transferring Connection Points to another player.
4. **Navigation** — Fastest Route and Adventure Route.
5. **Social** — Friends, squads, shared goals, leaderboards, meetups, social events and celebrating others’ achievements.
6. **Business** — Sponsored missions, map promotions, store rewards or discounts, location-based challenges, events and campaigns.
7. **Habits** — Background tracking and automatic detection of exercise. Users can still add these activities as manual missions.

### Technical exclusions

Permanent accounts, cloud sync of map progress, background location and the mobile app are out of scope. Only shared Favours and their related rewards and safety records use the backend.

## Open questions

- Does progression include ranks separate from levels or achievements beyond the five badges?
- Does the local profile show exploration history and a list of completed missions?
- How should the prototype treat business subscriptions and partnerships?

## Exploration and visibility

The map uses resolution-10 H3 hexes. Excellent and Good fixes explore immediately. Two consecutive precise fixes also explore the hexes crossed between them when the gap is at most 10 seconds and 300 metres. Moderate fixes require three qualifying samples in one hex. Low fixes reveal nearby scenery provisionally. Poor fixes leave the last usable view in place.

Unexplored fog rises from clear within 50 m to 10% at 150 m, 45% at 500 m and 90% from 1 km onward. When the accuracy radius exceeds the clear radius, all stops shift outward by the difference. Without a usable fix, unexplored land has 90% fog. Roads and labels remain visible.

Only exploration counts toward XP and hex missions. Each distinct explored hex gives 1 XP and stays clear after reload. Local progress stores sorted IDs without GPS samples, timestamps or visit order. Version 3 preserves version 2 progress. Active quest destinations are removed when quests end or are deleted. Profile → Delete my data clears progress and stops tracking.

In development, enable Simulate GPS and hold an arrow key to walk or drive. A tap sends a position directly. Send reading repeats the current target at the selected accuracy.

## Local quests

Local simulator Favours require a place chosen by search or map pin. Online Favours use typed place text only and do not track arrival. After acceptance, the first Excellent or Good helper reading inside that hex gives the sender an in-app notice. Delivery and confirmation are separate. In development, accept as Alex in Quests, then choose Alex under Simulator → Simulate GPS and tap the highlighted hex. Alex's simulated readings cannot earn exploration XP. Real GPS belongs to You.

Arrive uses local weekdays and same-day windows, including both endpoint minutes. Keep the app open. One Excellent or Good reading within 75 m counts even if you are already there. Weak GPS allows a self-report instead. The first check-in each day is final. A verified day earns 5 RP. Reaching the weekly goal with at least half verified earns 20 RP once. At most three quests can pay per day, including bonuses. Extra check-ins count toward progress. Weekly counts reset Monday. Only the last completion date, aggregate counts and reward status are retained, without arrival times.
