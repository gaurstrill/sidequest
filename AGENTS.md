# Project rules

- Use TypeScript in strict mode.
- Write game logic as pure functions in `/core` with unit tests. Keep browser and React imports out of `/core`.
- Put the web prototype in `/prototype`. Reserve `/app` for the future mobile app.
- Bind development servers to localhost only. Never listen on all interfaces.
- Never commit secrets, `.env` files, or real location history. Use made-up coordinates in tests.
- Work on one feature per branch. Run the tests and build before finishing.
- Ask before adding a dependency or going beyond the assigned task.
