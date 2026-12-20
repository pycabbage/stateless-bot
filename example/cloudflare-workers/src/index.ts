import { env } from "cloudflare:workers"
import { Hono } from "hono"
import { StatelessBot } from "stateless-bot"
import { handler } from "stateless-bot/hono"
import { ping, pong } from "./ping.tsx"

// The class must be exported from the entry module for Workflows to find it
export { PingWorkflow } from "./ping.tsx"

// Every definition is listed here. A missing one fails only when it is used (for example, when its button is clicked).
const bot = new StatelessBot([ping, pong])

const app = new Hono().post(
  "/api/interactions",
  handler(bot, { publicKey: env.DISCORD_PUBLIC_KEY })
)

export default app
