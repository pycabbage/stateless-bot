# Cloudflare Workers example

A Discord bot on Cloudflare Workers with Hono.

- `/ping` shows deferred responses: Discord first shows "thinking". The command returns `ctx.defer()` and starts a Workflow, and the Workflow fills in the response with `ctx.edit(...)`. The message it fills in has a Pong button.
- The Pong button replies with a new message that has a "Pong again" button. Each click posts a new message; it does not update the clicked one in place.

Files:

- `src/index.ts`: the Hono app (`POST /api/interactions`) and the list of definitions passed to `StatelessBot`
- `src/ping.tsx`: the `ping` command, `PingWorkflow` and the `pong` action
- `cloudflare.config.ts`: the Workflow, and the Discord public key and bot token as secret bindings

## Setup

From the repository root:

```sh
pnpm install
pnpm build
```

Create `.dev.vars` in this directory (it is git-ignored) with your application's public key and bot token:

```txt
DISCORD_PUBLIC_KEY=<public key>
DISCORD_BOT_TOKEN=<bot token>
```

Register the command. stateless-bot has no registration feature, so call the Discord API once. Use this `POST`, not the bulk `PUT`, which replaces all of the application's global commands. A `POST` with the name of an existing command overwrites that command.

```sh
curl -X POST "https://discord.com/api/v10/applications/$APPLICATION_ID/commands" \
  -H "Authorization: Bot $DISCORD_BOT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"type": 1, "name": "ping", "description": "Ping the bot"}'
```

## Run

From this directory:

```sh
pnpm dev
```

Discord sends interactions only to a public HTTPS URL, so to try the bot locally, run a tunnel to the dev server and set `https://<tunnel host>/api/interactions` as the Interactions Endpoint URL in the Discord Developer Portal. Saving the URL makes Discord send a signed Ping, so the server must already be running.

Vite answers a request whose `Host` is not `localhost` with `403 Blocked request. This host ("<tunnel host>") is not allowed.`, so start the server with the tunnel's host name in `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS`:

```sh
__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=<tunnel host> pnpm dev
```

For example, with a Cloudflare quick tunnel (`cloudflared tunnel --url http://localhost:5173`, which prints a `https://<random words>.trycloudflare.com` URL):

```sh
__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=.trycloudflare.com pnpm dev
```

The value is a comma-separated list. `host.example.com` allows that host only; `.example.com` allows `example.com` and all of its subdomains. This is an internal variable of Vite (checked in 8.4.4); the supported setting is `server.allowedHosts` in `vite.config.ts`.

While the tunnel is up, the dev server's Local Explorer at `/cdn-cgi/local/explorer` is public too. It shows Workflow instances and their params, which contain the interaction token, and it can terminate instances. Put `X_LOCAL_EXPLORER=false` in front of the start command to turn it off; the explorer is then unavailable locally as well:

```sh
X_LOCAL_EXPLORER=false __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=.trycloudflare.com pnpm dev
```

## Deploy

```sh
pnpm run deploy --secrets-file .dev.vars
```

`--secrets-file` uploads the two secrets declared in `cloudflare.config.ts` from that file along with the Worker. Use `pnpm run deploy`: `pnpm deploy` is a different, built-in pnpm command.

Then set `https://<your-worker>/api/interactions` as the Interactions Endpoint URL in the Discord Developer Portal.

## Types

The `Env` type and the types of `env` and `exports` from `cloudflare:workers` are generated from `cloudflare.config.ts`. Run `pnpm typecheck` after changing it.
