import { exports, WorkflowEntrypoint } from "cloudflare:workers"
import type { WorkflowEvent, WorkflowStep } from "cloudflare:workers"
import {
  ButtonStyle,
  defineAction,
  defineCommand,
  restore,
  type CommandContext,
  type Serialized,
} from "stateless-bot"

export const pong = defineAction("octocat.pong", async () => {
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

interface PingParams {
  ctx: Serialized<CommandContext>
}

export const ping = defineCommand("ping", async (ctx) => {
  const params: PingParams = { ctx: ctx.serialize() }
  await exports.PingWorkflow.create({ params })
  return ctx.defer()
})

export class PingWorkflow extends WorkflowEntrypoint<Env, PingParams> {
  async run(event: WorkflowEvent<PingParams>, step: WorkflowStep) {
    const ctx = restore(event.payload.ctx, { token: this.env.DISCORD_BOT_TOKEN })

    // Slow work would go here, in its own step.do

    await step.do("reply", () =>
      ctx.edit(<PingMessage message={`Command from ${ctx.user.username}`} />)
    )
  }
}
