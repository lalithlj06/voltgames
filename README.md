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

## Deploy on Vercel

1. Unzip the project. Push its contents to a GitHub repository, including api, public, package.json, package-lock.json and vercel.json at the root. Keep credentials out of Git.
2. Create a Redis database with native TLS connections, for example Upstash Redis. Copy its **Redis connection string** from the database's connection settings. It should look like `rediss://default:PASSWORD@HOST:PORT`. The HTTPS REST URL and REST token will not work here.
3. In Vercel, import the GitHub repository. Choose **Other** for the framework and leave the build command empty. The output directory is **public**, set in vercel.json. Vercel installs dependencies and serves api/rooms.js as a Node function. Use Node 24.
4. Set the private environment variable **REDIS_URL** to the complete connection string for Production. Use a separate database for Preview deployments if needed. Deploy or redeploy after setting it. Choose a function region near Redis for faster turns.
5. Open the deployed URL on two devices or in a normal and a private window. Pick the same game, create a room and join with the four-letter code. Keep the host tab open. In Numble both players must set a secret before the host can begin.

GitHub Pages alone cannot run the room API. Without REDIS_URL the hub and local modes still work. If creation fails, verify that the production environment has the native Redis URL, the database is reachable and the project was redeployed.

## Local development

Use Node 24 and an accessible Redis server. For example, start a disposable Redis container in one terminal with Docker.

```sh
docker run --rm -p 127.0.0.1:6379:6379 redis:7-alpine
```

In the project folder, run the following in a second terminal.

```sh
npm ci
REDIS_URL=redis://127.0.0.1:6379 npm start
```

Visit http://127.0.0.1:3000. Keep the server running for tests.

```sh
npx playwright install chromium
npm test
```

Set CHROMIUM_PATH to use an existing Chromium executable. BASE_URL can point at a public staging deployment. Tests create temporary rooms. They exercise simultaneous joins, code collisions, cross-game isolation, permission checks, local setup, online joining, guest reload and a gameplay action in each game.

## How rooms work

The browser uses public/rooms.js to poll the API about once per second per active player. Writes trigger a quicker refresh. The API stores one expiring record per game and room and uses Redis compare-and-set to handle competing joins. Records expire six hours after their last write, including heartbeats. Each browser profile keeps its own identity. Refresh in the same profile to reconnect. Two tabs sharing a profile count as the same player.

This is designed for casual play with friends. A four-letter code is shareable and guessable. The games rely on player browsers for rules, timers and some private moves. A determined participant could inspect or alter game state. Avoid sensitive information or prize play. For public traffic, configure Vercel rate limits on /api/rooms, monitor function and Redis usage and review server-side move validation. Prices and survey results are game content from the original files.
