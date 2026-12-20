import { verifyKey } from "discord-interactions"
import type { Context } from "hono"
import { defineHandler, defineMiddleware } from "hono/handler"
import { HTTPException } from "hono/http-exception"
import type { StatelessBot } from "./index.js"

const verifiedBody = "stateless-bot.verifiedBody"
interface Verified {
  Variables: { [verifiedBody]?: string }
}

function required(publicKey: string | undefined): string {
  if (!publicKey)
    throw new Error("publicKey is undefined: set it to your Discord application's public key")
  return publicKey
}

/** The raw body if the Discord signature is valid */
async function verify(c: Context, publicKey: string): Promise<string | undefined> {
  const signature = c.req.header("X-Signature-Ed25519")
  const timestamp = c.req.header("X-Signature-Timestamp")
  if (!signature || !timestamp) return undefined
  const body = await c.req.text()
  return (await verifyKey(body, signature, timestamp, publicKey)) ? body : undefined
}

function unauthorized() {
  return new HTTPException(401, { message: "invalid request signature" })
}

export function verifyKeyMiddleware(publicKey: string | undefined) {
  const key = required(publicKey)
  return defineMiddleware<Verified>(async (c, next) => {
    const body = await verify(c, key)
    if (body === undefined) throw unauthorized()
    c.set(verifiedBody, body)
    await next()
  })
}

/** Without publicKey, only requests that passed verifyKeyMiddleware are processed */
export function handler(bot: StatelessBot, options?: { publicKey: string | undefined }) {
  const key = options && required(options.publicKey)
  // defineHandler is @experimental in Hono 5.0.3; if it changes, fall back to a plain (c) => c.json(...)
  return defineHandler<Verified>(async (c) => {
    const body = key === undefined ? c.get(verifiedBody) : await verify(c, key)
    if (body === undefined) {
      if (key === undefined)
        throw new Error(
          "handler(bot) without publicKey must run after verifyKeyMiddleware(publicKey)"
        )
      throw unauthorized()
    }
    return bot.handle(JSON.parse(body))
  })
}
