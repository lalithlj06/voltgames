# VOLT

A six-game arcade built from the supplied HTML games. The entry page is in public/index.html. The game pages share fonts, navigation and styling in public/shared/theme.css. The fonts and their licenses are included.

| Game | Online players | Route |
| --- | --- | --- |
| Top 100 | 2–4 | /top100/ |
| Numble | 2 | /numble/ |
| Survey Says | 2 | /feud/ |
| Guess the Price | 2–4 | /price/ |
| Word Building | 2–4 | /words/ |
| Hand Cricket | 2 | /cricket/ |

## Supabase and Vercel

Use Node 24. The Vercel build bundles the Realtime browser library into public/realtime.js. The game files and Vercel function deploy together.

1. Use a dedicated Supabase project. Apply supabase/migrations/202612220001_volt_rooms.sql in the SQL editor and then run supabase/cleanup.sql for hourly removal of expired records. Allow public Realtime channels for change notifications. No player data is sent over the channel.
2. Generate a random 32-byte secret with a password manager. Keep it in Vercel as VOLT_GATEWAY_SECRET. Calculate its SHA-256 hex digest locally and insert only the digest into the private schema using the SQL below. The raw value must never be committed or used in frontend code.
3. Also set SUPABASE_URL (the HTTPS project URL without a trailing slash) and SUPABASE_PUBLISHABLE_KEY (a key beginning with sb_publishable_) in Vercel. Never use a secret or service-role key for this setting. Use an isolated project for testing previews.
4. Redeploy after changing environment variables. Run the tests against staging before deploying main. Switching databases starts with empty rooms, so let existing games finish before switching. Previous deployments can be restored for rollback.

```sql
insert into volt_private.gateway(singleton,digest) values(true,'REPLACE_WITH_64_CHARACTER_HEX_DIGEST')
on conflict (singleton) do update set digest=excluded.digest;
```

## Local tests

```sh
npm ci
npx playwright install chromium
npm run localdb
```

In another terminal run the suite against the in-memory development server.

```sh
BASE_URL=http://127.0.0.1:3021 npm test
```

Set CHROMIUM_PATH to an existing Chromium executable if needed. The development server uses PGlite to execute the actual PostgreSQL migration and simulates the Supabase REST and Realtime endpoints. It uses no cloud credentials. With the three cloud variables exported, npm start runs against Supabase on http://127.0.0.1:3000.

## How rooms work

Only the API has the gateway secret to read or update private records. Players have a browser-specific token. Each room has a revision checked on every write to prevent simultaneous joins from bypassing capacity. Rooms expire six hours after their last write. The Realtime channel uses a random topic to notify members to fetch authorized state. While connected, a 15-second check recovers missed notifications. When disconnected, clients check at 1.2-second intervals. Player heartbeats still generate traffic. Monitor Supabase Realtime, database and Vercel usage.

VOLT is intended for casual games. Keep the host tab open and use separate browser profiles for separate players. The clients implement game rules and timers. Participants could inspect game data or manipulate moves. Avoid sensitive data and prize play.
