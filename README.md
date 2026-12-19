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

const bot = new StatelessBot(pong, ping)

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

A handler returns what Discord receives: a `<message>` or `ctx.defer()`.
Props are the Discord API field names as they are, except `custom_id`, which is `actionSetId`.
Inside JSX, a definition can reference itself or another definition through `.id`.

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

export const bot = new StatelessBot(ping, pingCommand, pong)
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

The handler has already returned by then, so the work runs somewhere else. `ctx.serialize()` returns a string, and `restore()` rebuilds the context from it in another Worker, a workflow, or another process. stateless-bot only produces and consumes that string; how it travels is your code.

With Cloudflare Workflows:

```tsx
import { env, WorkflowEntrypoint } from "cloudflare:workers"
import type { WorkflowEvent, WorkflowStep } from "cloudflare:workers"
import { defineCommand, restore, type CommandContext, type Serialized } from "stateless-bot"

interface ReportParams {
  ctx: Serialized<CommandContext>
}

export const report = defineCommand("report", async (ctx) => {
  const params: ReportParams = { ctx: ctx.serialize() }
  await env.REPORT_WORKFLOW.create({ params })
  return ctx.defer()
})

export class ReportWorkflow extends WorkflowEntrypoint<Env, ReportParams> {
  async run(event: WorkflowEvent<ReportParams>, step: WorkflowStep) {
    const ctx = restore(event.payload.ctx)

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

Bind the workflow in `wrangler.jsonc`. `class_name` must match the exported class:

```jsonc
"workflows": [
  { "name": "report-workflow", "binding": "REPORT_WORKFLOW", "class_name": "ReportWorkflow" }
]
```

`report` is passed to `new StatelessBot(...)` like any other definition.

- Discord needs the first response within 3 seconds. Return `ctx.defer()` if the work may take longer.
- The interaction token is valid for 15 minutes, so the deferred work, including the last `ctx.edit(...)`, must finish within that.
- `ctx.edit(...)` and `ctx.followup(...)` throw when Discord rejects the request. Keep each in its own `step.do` so that Workflows retries it, for example when the workflow starts before Discord has processed the deferred response.
- The serialized string contains that token. Treat it as a secret.
- `restore` needs neither the bot instance nor a bot token.
- The same pattern works with any system that can pass a string, such as Vercel Workflows or a queue.
