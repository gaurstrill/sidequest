# Project rules

- Use TypeScript in strict mode.
- Write game logic as pure functions in `/core` with unit tests. Keep browser and React imports out of `/core`.
- Put the web prototype in `/prototype`. Reserve `/app` for the future mobile app.
- Bind development servers to localhost only. Never listen on all interfaces.
- Never commit secrets, `.env` files, or real location history. Use made-up coordinates in tests.
- Work on one feature per branch. Run the tests and build before finishing.
- Ask before adding a dependency or going beyond the assigned task.
- Install dependencies with `npm ci --prefix core` and `npm ci --prefix prototype`. Run tests and builds from `/prototype`.
- Keep all H3 calls in `/core/cells.ts` and resolution in `/core/grid.config.ts`. Keep explored IDs sorted and unique. Store aggregate progress and quests locally. Only active quests may store destinations on this device. Remove destinations on completion, expiry, cancellation or deletion. Never store GPS samples, routes, visit order or arrival times.
- Keep visibility separate from exploration. Only qualifying hexes earn XP or mission credit. Render fog with a map-anchored canvas source below roads and labels.
