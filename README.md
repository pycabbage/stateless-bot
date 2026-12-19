# stateless-bot

A framework for stateless Discord bot, a toolkit for focusing on domain logic.

## Usage

```jsx
import { Hono } from "hono"
import {
  StatelessBot,
  ButtonStyle,
  type ActionContext,
  type CommandContext,
} from "stateless-bot"
import {
  handler,
} from "stateless-bot/hono"

const bot = new StatelessBot()

const pong = bot.defineAction("octocat.pong", async (ctx: ActionContext) => {
  ctx.response(
    <message>
      <container>
        <text-display>
          Pong!
        </text-display>
      </container>
      <action-row>
        <button
          style={ButtonStyle.Green}
          label="Pong again"
          emoji={{ name: "✅", animated: false }}
          actionSetId={pong.id}
        />
      </action-row>
    </message>
  )
})

interface PingModalProps {
  message: string
}
function FooModal({ message }: PingModalProps) {
  return (
    <message>
      <container>
        <text-display>
          Ping me to test the bot.
        </text-display>

        {message && (
          <text-display>
            {message}
          </text-display>
        )}
      </container>

      <action-row>
        <button
          style={ButtonStyle.Green}
          label="Pong"
          emoji={{ name: "✅", animated: false }}
          actionSetId={ping.id}
        />
      </action-row>
    </message>
  )
}

bot.defineCommand("ping", (ctx: CommandContext) => {
  return ctx.response(
    <FooModal message={`Command from ${ctx.user.username}`} />
  )
})

const app = new Hono()
  .post("/api/interactions", handler(bot, {
    publicKey: process.env.DISCORD_PUBLIC_KEY
  }))
  // or you can write
  //import { verifyKeyMiddleware } from "hono/middleware"
  //app.post("/api/interactions", verifyKeyMiddleware(process.env.DISCORD_PUBLIC_KEY), handler(bot))

export default app
```
