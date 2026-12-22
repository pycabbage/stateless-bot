# stateless-bot

A framework for stateless Discord bot, a toolkit for focusing on domain logic.

## Setup

Add these two compiler options to `tsconfig.json`:

```jsonc
{
  "compilerOptions": {
    "jsx": "react-jsx",
    "jsxImportSource": "stateless-bot",
  },
}
```

## Usage

```tsx
import { Hono } from "hono"
import { StatelessBot, ButtonStyle, defineAction, defineCommand } from "stateless-bot"
import { handler } from "stateless-bot/hono"

const pong = defineAction("octocat.pong", async () => {
  return (
    <message>
      <container>
        <text-display>Pong!</text-display>
      </container>
      <action-row>
        <button
          style={ButtonStyle.Success}
          label="Pong again"
          emoji={{ name: "✅", animated: false }}
          actionSetId={pong.id}
        />
      </action-row>
    </message>
  )
})

interface PingMessageProps {
  message: string
}
function PingMessage({ message }: PingMessageProps) {
  return (
    <message>
      <container>
        <text-display>Ping me to test the bot.</text-display>

        {message && <text-display>{message}</text-display>}
      </container>

      <action-row>
        <button
          style={ButtonStyle.Success}
          label="Pong"
          emoji={{ name: "✅", animated: false }}
          actionSetId={pong.id}
        />
      </action-row>
    </message>
  )
}

const ping = defineCommand("ping", (ctx) => {
  return <PingMessage message={`Command from ${ctx.user.username}`} />
})

const bot = new StatelessBot([pong, ping])

const app = new Hono().post(
  "/api/interactions",
  handler(bot, {
    publicKey: process.env.DISCORD_PUBLIC_KEY,
  })
)
// or you can write
//import { handler, verifyKeyMiddleware } from "stateless-bot/hono"
//app.post("/api/interactions", verifyKeyMiddleware(process.env.DISCORD_PUBLIC_KEY), handler(bot))

export default app
```

A request without a valid signature is rejected by throwing `HTTPException` 401; if your app sets `app.onError`, return `err.getResponse()` for an `HTTPException`, or Discord will stop accepting the endpoint.

A handler returns what Discord receives: a `<message>` or `ctx.defer()`.
Props are the Discord API field names as they are, except `custom_id`, which is `actionSetId`.
Inside JSX, a definition can reference itself or another definition through `.id`.

## Elements

`<message>` is the response. Every other element is a Discord message component:

| Element                | Discord component          | Children |
| ---------------------- | -------------------------- | -------- |
| `<action-row>`         | Action Row                 | elements |
| `<button>`             | Button                     | none     |
| `<string-select>`      | String Select              | none     |
| `<user-select>`        | User Select                | none     |
| `<role-select>`        | Role Select                | none     |
| `<mentionable-select>` | Mentionable Select         | none     |
| `<channel-select>`     | Channel Select             | none     |
| `<section>`            | Section                    | elements |
| `<text-display>`       | Text Display               | text     |
| `<thumbnail>`          | Thumbnail                  | none     |
| `<media-gallery>`      | Media Gallery              | none     |
| `<file>`               | File                       | none     |
| `<separator>`          | Separator                  | none     |
| `<container>`          | Container                  | elements |
| `<collapsible>`        | Collapsible (preview)      | none     |
| `<overflow-menu>`      | Overflow Menu (preview)    | none     |
| `<menu-action-item>`   | Menu Action Item (preview) | none     |

Collapsible, overflow menu and menu action item are marked unstable (preview) in discord-api-types.

Where Discord holds components in a field other than `components`, that prop takes elements: section `accessory`, collapsible `items[].components` and overflow menu `groups[].components`. Other data, such as select `options` or media gallery `items`, stays plain objects.

```tsx
<section accessory={<thumbnail media={{ url: "https://example.com/a.png" }} />}>
  <text-display>Hello</text-display>
</section>
<collapsible items={[{ label: "More", components: [<text-display>Details</text-display>] }]} />
```

Placing an element where Discord does not allow it throws, for example `<action-row> cannot contain <text-display>`.

In an action handler, read a select's values from `ctx.interaction.data` after checking `ctx.interaction.data.component_type === ComponentType.StringSelect` (`ComponentType` is from `discord-api-types/v10`).

`<file>` does not work yet: it needs an uploaded attachment (`attachment://…`), and stateless-bot only sends JSON.

## Splitting into files

`pong.tsx`

```tsx
import { ButtonStyle, defineAction } from "stateless-bot"
import { ping } from "./ping.js"

export const pong = defineAction("octocat.pong", async (ctx) => {
  return (
    <message>
      <container>
        <text-display>Pong, {ctx.user.username}!</text-display>
      </container>
      <action-row>
        <button
          style={ButtonStyle.Success}
          label="Pong again"
          emoji={{ name: "✅", animated: false }}
          actionSetId={pong.id}
        />
        <button style={ButtonStyle.Secondary} label="Back" actionSetId={ping.id} />
      </action-row>
    </message>
  )
})
```

`ping.tsx`

```tsx
import { ButtonStyle, defineAction, defineCommand } from "stateless-bot"
import { pong } from "./pong.js"

interface PingMessageProps {
  message: string
}
export function PingMessage({ message }: PingMessageProps) {
  return (
    <message>
      <container>
        <text-display>Ping me to test the bot.</text-display>
        {message && <text-display>{message}</text-display>}
      </container>
      <action-row>
        <button
          style={ButtonStyle.Success}
          label="Pong"
          emoji={{ name: "✅", animated: false }}
          actionSetId={pong.id}
        />
      </action-row>
    </message>
  )
}

export const ping = defineAction("octocat.ping", (ctx) => (
  <PingMessage message={`Back from ${ctx.user.username}`} />
))

export const pingCommand = defineCommand("ping", (ctx) => (
  <PingMessage message={`Command from ${ctx.user.username}`} />
))
```

`app.ts`

```ts
import { StatelessBot } from "stateless-bot"
import { ping, pingCommand } from "./ping.js"
import { pong } from "./pong.js"

export const bot = new StatelessBot([ping, pingCommand, pong])
```

A definition is a plain value and never imports the bot. The entry file lists every definition, so nothing depends on side-effect imports. Files can import each other as `ping.tsx` and `pong.tsx` do, as long as `.id` is read inside a handler or a component and not at the top level of a module.

## Deferred responses

When the work takes longer than a handler can wait, return `ctx.defer()`:

```tsx
import { defineCommand } from "stateless-bot"

export const slow = defineCommand("slow", async (ctx) => {
  return ctx.defer()
})
```

Later, `ctx.edit(<message>…</message>)` fills in the deferred response and `ctx.followup(<message>…</message>)` sends an additional message.

The handler has already returned by then, so the work runs somewhere else. `ctx.serialize()` returns a string, and `restore(serialized, { token })` rebuilds the context from it in another Worker, a workflow, or another process. stateless-bot only produces and consumes that string; how it travels is your code. `token` is the bot token and is optional; see the notes below.

With Cloudflare Workflows:

```tsx
import { exports, WorkflowEntrypoint } from "cloudflare:workers"
import type { WorkflowEvent, WorkflowStep } from "cloudflare:workers"
import { defineCommand, restore, type CommandContext, type Serialized } from "stateless-bot"

interface ReportParams {
  ctx: Serialized<CommandContext>
}

export const report = defineCommand("report", async (ctx) => {
  const params: ReportParams = { ctx: ctx.serialize() }
  await exports.ReportWorkflow.create({ params })
  return ctx.defer()
})

export class ReportWorkflow extends WorkflowEntrypoint<Env, ReportParams> {
  async run(event: WorkflowEvent<ReportParams>, step: WorkflowStep) {
    const ctx = restore(event.payload.ctx, { token: this.env.DISCORD_BOT_TOKEN })

    const lines = await step.do("collect", async () => [`Report for ${ctx.user.username}`])

    await step.do("reply", () =>
      ctx.edit(
        <message>
          <container>
            <text-display>{lines.join("\n")}</text-display>
          </container>
        </message>
      )
    )
  }
}
```

The workflow class is declared under `exports` in `cloudflare.config.ts`, and `DISCORD_BOT_TOKEN` is a secret binding. [`example/cloudflare-workers`](example/cloudflare-workers) is a complete project that applies this pattern to its `ping` command.

`report` is passed to `new StatelessBot([...])` like any other definition.

- Discord needs the first response within 3 seconds. Return `ctx.defer()` if the work may take longer.
- The interaction token is valid for 15 minutes. Until then `ctx.edit(...)` and `ctx.followup(...)` use it.
- After 15 minutes, `ctx.edit(...)` edits the original response with the bot token, if you passed one with `{ token }` to `restore(...)` or `new StatelessBot([...], { token })`. It looks the response up in the channel, so the bot must be able to read the channel and the response must not be ephemeral. Without a token, or when the response is not found, `ctx.edit(...)` throws. `ctx.followup(...)` is not available after 15 minutes and throws.
- `ctx.edit(...)` and `ctx.followup(...)` throw when Discord rejects the request. Keep each in its own `step.do` so that Workflows retries it, for example when the workflow starts before Discord has processed the deferred response.
- The serialized string contains the interaction token. Treat it as a secret. It never contains the bot token.
- `restore` does not need the bot instance. It needs a bot token only for edits after the interaction token expires.
- The same pattern works with any system that can pass a string, such as Vercel Workflows or a queue.

## Sending messages outside interactions

`<message>` renders to an interaction response (`{ type: 4, data }`), which is what interaction handlers return directly. When sending or editing messages through Discord's REST API, pass it to `toMessage()` to extract the message JSON body (`MessageData`):

With `@discordjs/rest`:

```tsx
import { REST } from "@discordjs/rest"
import { Routes } from "discord-api-types/v10"
import { toMessage } from "stateless-bot"

const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_BOT_TOKEN)

await rest.post(Routes.channelMessages(channelId), {
  body: toMessage(
    <message>
      <container>
        <text-display>Hello from REST!</text-display>
      </container>
    </message>
  ),
})
```

With `fetch`:

```tsx
import { RouteBases, Routes } from "discord-api-types/v10"
import { toMessage } from "stateless-bot"

await fetch(RouteBases.api + Routes.channelMessages(channelId), {
  method: "POST",
  headers: {
    authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}`,
    "content-type": "application/json",
  },
  body: JSON.stringify(toMessage(<PingMessage message="Scheduled ping" />)),
})
```

`toMessage()` accepts any `<message>` element or function component returning one (with `MessageFlags.IsComponentsV2` already set in `flags`) and throws a `TypeError` for bare components. Its return type (`MessageData`) is assignable to Discord REST message body types (channel messages, edits, and webhooks) and can be spread with endpoint-specific fields such as `message_reference` or `username`.
