# Real Favours · Stage 1

## Local setup

Use a disposable local Supabase project, with anonymous sign-ins enabled in Auth. For a Supabase CLI project the setting is `enable_anonymous_sign_ins = true` under `[auth]`. Keep services local. Apply [the migration](../supabase/migrations/20261228000100_real_favours.sql) to that local database. Keep `sq_private` out of the Data API exposed schemas. The app uses only the public wrappers and the participant-filtered favours table.

In the ignored `prototype/.env.local`, set `SUPABASE_URL` to the local API origin and `SUPABASE_PUBLISHABLE_KEY` to the local project's publishable key. Leave the routing settings intact. Restart with `npm run dev --prefix prototype`. The build embeds those two public settings. Never use a service-role key, secret key, database password or JWT signing secret. Without configuration, development keeps the existing local simulator.

The anonymous identity belongs to the browser profile. **Clearing browser data loses access.** A nickname is a display name and cannot recover the account. Anonymous sign-ins use the authenticated database role. Before any public release, review Auth abuse controls, including CAPTCHA. See [Supabase anonymous sign-ins](https://supabase.com/docs/guides/auth/auth-anonymous), [API keys](https://supabase.com/docs/guides/getting-started/api-keys), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) and [function privileges](https://supabase.com/docs/guides/database/functions).

## Manual two-browser test

Use separate profiles or different browsers on the same machine. Two ordinary tabs share an identity. Deny geolocation in both. Use fictional details.

1. Open the localhost Vite URL in A and B. Open Quests and register nicknames River and Sky respectively. Reload both and check the nicknames persist. Stay in online mode.
2. In A, choose New quest → Favour. Enter “Pick up a book”, “Library entrance” and “Coffee”. Send. Copy the private code before dismissing it. Only its hash is stored in the database. Losing the code requires cancelling the pending Favour and creating another.
3. In B, refresh Quests. The request must be absent. In **Test an invite code**, paste the code. Before pressing **See quest**, refresh again. The request must still be absent. Paste again and press **See quest**. River's request should appear. Retry the same code and check for “Invite already used”. A made-up code should fail.
4. In B, counter with “Tea”. In A, press Refresh, accept the counter and check the offer. In B, refresh and mark delivered. B cannot confirm. In A, refresh and double-click Confirm delivery.
5. Refresh B twice. Expect 10 Connection Points, one IOU for Tea and no duplicate credit. Redeem the IOU, reload, and check that redemption persists and the points remain. A earns no points. Repeat with reversed roles and decline instead. Neither balance should change.
6. Inspect requests to the Supabase origin. New Favours send only typed title, place, offer and deadline. No hex IDs, readings, map pins, routes or device progress should appear. Enable the local simulator and verify local rewards stay separate.
7. To test expiration without waiting, create another invite. In the disposable database as its owner, run the following, then try the new code in B. This ages all unused test invites.

```sql
update sq_private.invites set created_at = now() - interval '49 hours' where not used;
```

Expect “Invite expired”. Unclaimed codes expire after 48 hours or sooner at the quest deadline. Each identity can create 10 invites in a rolling hour, including cancelled ones. Anyone holding an unused code can claim it. Share it privately.

## Database checks and stage boundary

Run [the SQL checks](../supabase/tests/favours.sql) as postgres against a disposable migrated database with `psql -X -v ON_ERROR_STOP=1 -f supabase/tests/favours.sql`. They use synthetic identities, exercise anonymous preview twice before claiming, and roll back their fixtures. For a race check, open two database sessions acting as the same sender for a delivered Favour. In the first, begin a transaction and call `public.sq_act` with its ID and `confirm`. Call the same function in the second session before committing the first. The second call should wait, then reject. Only one confirmed row with 10 points should exist.

Stage 1 uses manual refresh and development code entry. WhatsApp links, focus refresh, blocking, reporting and server deletion belong to Stage 2. Delete my data currently resets device progress only. Clearing storage is not server deletion.
