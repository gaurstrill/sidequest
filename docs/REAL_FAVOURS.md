# Real Favours

## Local setup

Use a disposable local Supabase project, with anonymous sign-ins enabled in Auth. For a Supabase CLI project the setting is `enable_anonymous_sign_ins = true` under `[auth]`. Keep services local. Apply [the base migration](../supabase/migrations/20261228000100_real_favours.sql) followed by [invite safety](../supabase/migrations/20261228000200_invite_safety.sql) to that local database. Keep `sq_private` out of the Data API exposed schemas. The app uses only the public wrappers and the participant-filtered favours table.

In the ignored `prototype/.env.local`, set `SUPABASE_URL` to the local API origin and `SUPABASE_PUBLISHABLE_KEY` to the local project's publishable key. Leave the routing settings intact. Restart with `npm run dev --prefix prototype`. Only the development server uses those two public settings. Production builds ignore them. Never use a service-role key, secret key, database password or JWT signing secret. Without configuration, development keeps the existing local simulator.

The anonymous identity belongs to the browser profile. **Clearing browser data loses access.** A nickname is a display name and cannot recover the account. Anonymous sign-ins use the authenticated database role. Before any public release, review Auth abuse controls, including CAPTCHA. See [Supabase anonymous sign-ins](https://supabase.com/docs/guides/auth/auth-anonymous), [API keys](https://supabase.com/docs/guides/getting-started/api-keys), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) and [function privileges](https://supabase.com/docs/guides/database/functions).

## Manual two-browser test

Use two separate browser profiles on the same computer. Ordinary tabs share an identity. Localhost links only work on this machine. Use fictional details. You can inspect the WhatsApp link target and copy the invitation directly between the browsers without sending a message.

1. Open the localhost Vite URL in A and choose Quests. Register as River. Choose New quest → Favour. Enter “Pick up a book”, “Library entrance” and “Coffee”. Send.
2. Check Share on WhatsApp. Only a generic invitation and a link should appear in the draft. Copy the private link before leaving. The random code lives in the fragment, which a normal HTTP preview request omits. The server stores only a hash. Anyone holding an unused link can claim it.
3. Open the copied URL in B. Expect River’s nickname, a nickname field and See quest. No GPS prompt or request details should appear. Reload before claiming and verify the same preview. Enter Sky and tap See quest. Try reopening the original link in a new tab. It should say it was used. Dismiss the preview.
4. In B, counter with “Tea”. Check Tell them on WhatsApp contains a generic update link ending in `#quests` without a code or quest details. Focus A and accept the counter. Return to B and mark delivered. B cannot confirm. In A, double-click Confirm delivery.
5. Reload B and check IOUs for 10 Connection Points and one IOU for Tea. Redeem and reload. Expect one redeemed IOU and 10 points. A earns no points. Try the reverse roles and decline before testing Block.
6. In B, report the completed Favour and choose a reason. Check the receipt and verify one record in `sq_private.reports` as the database owner. Reports are private records for review. No message is sent. Block River. In A, send a fresh invite. B cannot claim it. The code remains unused. Blocks apply to future claims in either direction between those anonymous identities. Existing Favours remain available.
7. In A, open Profile → Delete my data. Read the confirmation before proceeding. Refresh B. Shared Favours and their IOUs should disappear while Sky retains 10 points. Check A’s local progress is empty and Quests prompts for a nickname. Confirm the account, invites, blocks and reports linked to the deleted records are gone in the database. A message already sent via WhatsApp is outside the app’s control.
8. Verify the production demo keeps the simulator and hides online Favours and route navigation. Use the development server for online checks. The HTML requests no indexing. Inspect Supabase requests for the absence of GPS readings, hexes, device progress and routes. To test expiration with a fresh unused invite, run this only on the disposable test database.

```sql
update sq_private.invites set created_at = now() - interval '49 hours' where not used;
```

Expect “Invite expired”. Unclaimed codes expire after 48 hours or sooner at the quest deadline. Each identity can create 10 invites in a rolling hour, including cancelled ones. Anyone holding an unused code can claim it. Share it privately.

## Database checks

Run [Favour checks](../supabase/tests/favours.sql) and [safety checks](../supabase/tests/invite_safety.sql) as postgres against a disposable migrated database with `psql -X -v ON_ERROR_STOP=1 -f supabase/tests/favours.sql -f supabase/tests/invite_safety.sql`. They use synthetic identities, exercise anonymous preview twice before claiming, and roll back their fixtures. For a race check, open two database sessions acting as the same sender for a delivered Favour. In the first, begin a transaction and call `public.sq_act` with its ID and `confirm`. Call the same function in the second session before committing the first. The second call should wait, then reject. Only one confirmed row with 10 points should exist.

## Deletion

Deletion requires a valid session for online data. The server function targets only the signed-in anonymous user. Deleting that Auth row cascades to their profile, blocks, reports, invitations, shared Favours and IOUs. Only an aggregate credit remains for surviving helpers. The browser signs out locally and clears device progress after the server call succeeds. If the server call fails, reconnect and retry before clearing browser storage.
