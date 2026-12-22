import assert from "node:assert/strict"
import { test } from "node:test"
import type { APIInteraction } from "discord-api-types/v10"
import { ComponentType } from "discord-api-types/v10"
import { Hono } from "hono"
import { HTTPException } from "hono/http-exception"
import {
  ButtonStyle,
  MessageFlags,
  StatelessBot,
  defineAction,
  defineCommand,
  restore,
  toMessage,
} from "stateless-bot"
import { handler, verifyKeyMiddleware } from "stateless-bot/hono"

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

function PingMessage({ message }: { message: string }) {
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

function pingButton(label: string) {
  return {
    type: ComponentType.ActionRow,
    components: [
      {
        type: ComponentType.Button,
        style: ButtonStyle.Success,
        label,
        emoji: { name: "✅", animated: false },
        custom_id: "octocat.pong",
      },
    ],
  }
}

function pingJson(...texts: string[]) {
  return {
    type: 4,
    data: {
      flags: MessageFlags.IsComponentsV2,
      components: [
        {
          type: ComponentType.Container,
          components: texts.map((content) => ({ type: ComponentType.TextDisplay, content })),
        },
        pingButton("Pong"),
      ],
    },
  }
}

// Fixtures go through JSON like real requests; they are not complete API objects.
function interaction(fields: object): APIInteraction {
  return JSON.parse(JSON.stringify(fields))
}

function snowflake(ageMs: number) {
  return String(BigInt(Date.now() - ageMs - 1420070400000) << 22n)
}
const expiredAge = 16 * 60 * 1000

await test("jsx", async (t) => {
  await t.test("renders <message> to the API response", () => {
    assert.deepEqual(<PingMessage message="hi" />, pingJson("Ping me to test the bot.", "hi"))
  })

  await t.test("drops falsy children", () => {
    assert.deepEqual(<PingMessage message="" />, pingJson("Ping me to test the bot."))
  })

  await t.test("renders 0 in text but drops it among elements", () => {
    assert.deepEqual(<text-display>Count: {0}</text-display>, {
      type: ComponentType.TextDisplay,
      content: "Count: 0",
    })
    const count: number = 0
    assert.deepEqual(<container>{count && <text-display>x</text-display>}</container>, {
      type: ComponentType.Container,
      components: [],
    })
  })

  await t.test("throws on an invalid child", () => {
    assert.throws(
      () => (
        <action-row>
          <text-display>x</text-display>
        </action-row>
      ),
      /<action-row> cannot contain <text-display>/
    )
  })
})

await test("toMessage", async (t) => {
  await t.test("extracts data from <message>", () => {
    assert.deepEqual(
      toMessage(
        <message>
          <text-display>Hello</text-display>
        </message>
      ),
      {
        flags: MessageFlags.IsComponentsV2,
        components: [{ type: ComponentType.TextDisplay, content: "Hello" }],
      }
    )
  })

  await t.test("extracts data from a function component", () => {
    assert.deepEqual(
      toMessage(<PingMessage message="hi" />),
      pingJson("Ping me to test the bot.", "hi").data
    )
  })

  await t.test("preserves custom flags and message options", () => {
    assert.deepEqual(
      toMessage(
        <message flags={MessageFlags.Ephemeral} allowed_mentions={{ parse: [] }}>
          <text-display>Secret</text-display>
        </message>
      ),
      {
        flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
        allowed_mentions: { parse: [] },
        components: [{ type: ComponentType.TextDisplay, content: "Secret" }],
      }
    )
  })

  await t.test("throws TypeError on bare components", () => {
    assert.throws(() => toMessage(<text-display>x</text-display>), {
      name: "TypeError",
      message: "root must be <message>",
    })
    assert.throws(
      () => toMessage(<button style={ButtonStyle.Primary} label="Click" actionSetId="a" />),
      {
        name: "TypeError",
        message: "root must be <message>",
      }
    )
  })
})

await test("StatelessBot.handle", async (t) => {
  const bot = new StatelessBot([pong, ping])

  await t.test("answers Ping with Pong", async () => {
    assert.deepEqual(await bot.handle(interaction({ type: 1 })), { type: 1 })
  })

  await t.test("dispatches a command by name", async () => {
    const reply = await bot.handle(
      interaction({ type: 2, data: { name: "ping" }, user: { username: "alice" } })
    )
    assert.deepEqual(reply, pingJson("Ping me to test the bot.", "Command from alice"))
  })

  await t.test("dispatches an action by custom_id", async () => {
    const reply = await bot.handle(
      interaction({ type: 3, data: { custom_id: "octocat.pong" }, member: { user: {} } })
    )
    assert.deepEqual(reply, {
      type: 4,
      data: {
        flags: MessageFlags.IsComponentsV2,
        components: [
          {
            type: ComponentType.Container,
            components: [{ type: ComponentType.TextDisplay, content: "Pong!" }],
          },
          pingButton("Pong again"),
        ],
      },
    })
  })

  await t.test("rejects an unregistered id", async () => {
    await assert.rejects(
      bot.handle(interaction({ type: 3, data: { custom_id: "nope" } })),
      /not registered/
    )
  })

  await t.test("throws on a duplicate id", () => {
    assert.throws(() => new StatelessBot([pong, pong]), /defined twice/)
  })

  await t.test("rejects a bare component", async () => {
    const bare = defineCommand("bare", () => (
      <container>
        <text-display>x</text-display>
      </container>
    ))
    await assert.rejects(
      new StatelessBot([bare]).handle(interaction({ type: 2, data: { name: "bare" } })),
      /must return <message> or ctx.defer\(\)/
    )
  })

  await t.test("rejects a bare <separator />, which has only a type", async () => {
    const bare = defineCommand("separator", () => <separator />)
    await assert.rejects(
      new StatelessBot([bare]).handle(interaction({ type: 2, data: { name: "separator" } })),
      /"separator" must return <message> or ctx.defer\(\)/
    )
    await assert.rejects(restore("{}").edit(<separator />), /root must be <message>/)
  })
})

await test("serialize / restore round-trips without the bot token", async () => {
  let serialized = ""
  const slow = defineCommand("slow", (ctx) => {
    serialized = ctx.serialize()
    return ctx.defer()
  })
  const source = {
    type: 2,
    id: "1",
    token: "itok",
    data: { name: "slow" },
    user: { username: "bob" },
  }
  const reply = await new StatelessBot([slow], { token: "bot-secret" }).handle(interaction(source))
  assert.deepEqual(reply, { type: 5, data: undefined })
  assert.ok(!serialized.includes("bot-secret"))
  const ctx = restore(serialized)
  assert.deepEqual(ctx.interaction, source)
  assert.equal(ctx.user.username, "bob")
})

await test("edit / followup", async (t) => {
  // A fetch that records each request and answers with the given responses in order
  function stub(...responses: Response[]) {
    const calls: { url: unknown; method?: string; headers: Headers; body?: unknown }[] = []
    async function send(url: RequestInfo | URL, init?: RequestInit): Promise<Response> {
      calls.push({
        url,
        method: init?.method,
        headers: new Headers(init?.headers),
        body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
      })
      return responses.shift() ?? new Response("{}")
    }
    return { calls, send }
  }

  function ctxFor(id: string, send: typeof fetch, token?: string) {
    const source = {
      type: 2,
      id,
      application_id: "app",
      token: "itok",
      channel: { id: "c1", type: 0 },
    }
    return { source, ctx: restore(JSON.stringify(source), { token, fetch: send }) }
  }
  const fresh = snowflake(0)
  const old = snowflake(expiredAge)

  const reply = <PingMessage message="" />
  const body = pingJson("Ping me to test the bot.").data
  const api = "https://discord.com/api/v10"

  await t.test("edits through the webhook while the token is valid", async () => {
    const { calls, send } = stub()
    const { ctx, source } = ctxFor(fresh, send, "bot")
    // The options (bot token, fetch) never reach the serialized string
    assert.deepEqual(JSON.parse(ctx.serialize()), source)
    await ctx.edit(reply)
    assert.equal(calls.length, 1)
    const [call] = calls
    // discord-api-types' Routes percent-encodes "@original"
    assert.equal(call?.url, `${api}/webhooks/app/itok/messages/%40original`)
    assert.equal(call?.method, "PATCH")
    assert.equal(call?.headers.get("authorization"), null)
    assert.equal(call?.headers.get("content-type"), "application/json")
    assert.deepEqual(call?.body, body)
  })

  await t.test("throws with status and body on a non-OK response", async () => {
    const { send } = stub(new Response("Unknown Webhook", { status: 404 }))
    await assert.rejects(ctxFor(fresh, send).ctx.edit(reply), /404: Unknown Webhook/)
  })

  for (const [name, metadata, target] of [
    ["original response", {}, "m1"],
    ["follow-up", { original_response_message_id: "o1" }, "o1"],
  ] as const) {
    await t.test(`after expiry, finds the ${name} and edits with the bot token`, async () => {
      const { calls, send } = stub(
        Response.json([
          { id: "m0", interaction_metadata: { id: "other" } },
          { id: "m1", interaction_metadata: { id: old, ...metadata } },
        ])
      )
      await ctxFor(old, send, "bot").ctx.edit(reply)
      assert.deepEqual(
        calls.map((c) => [c.method, c.url, c.headers.get("authorization")]),
        [
          ["GET", `${api}/channels/c1/messages?around=${old}&limit=100`, "Bot bot"],
          ["PATCH", `${api}/channels/c1/messages/${target}`, "Bot bot"],
        ]
      )
      assert.equal(calls[1]?.headers.get("content-type"), "application/json")
      assert.deepEqual(calls[1]?.body, body)
    })
  }

  await t.test("after expiry, a rejected lookup throws", async () => {
    const { send } = stub(new Response("Missing Access", { status: 403 }))
    await assert.rejects(
      ctxFor(old, send, "bot").ctx.edit(reply),
      /GET failed with 403: Missing Access/
    )
  })

  await t.test("after expiry, a rejected channel edit throws", async () => {
    const { send } = stub(
      Response.json([{ id: "m1", interaction_metadata: { id: old } }]),
      new Response("Missing Permissions", { status: 403 })
    )
    await assert.rejects(
      ctxFor(old, send, "bot").ctx.edit(reply),
      /PATCH failed with 403: Missing Permissions/
    )
  })

  await t.test("sends a follow-up through the webhook without the bot token", async () => {
    const { calls, send } = stub()
    await ctxFor(fresh, send, "bot").ctx.followup(reply)
    assert.equal(calls.length, 1)
    const [call] = calls
    assert.equal(call?.url, `${api}/webhooks/app/itok`)
    assert.equal(call?.method, "POST")
    assert.equal(call?.headers.get("authorization"), null)
    assert.equal(call?.headers.get("content-type"), "application/json")
    assert.deepEqual(call?.body, body)
  })

  await t.test("a rejected follow-up throws", async () => {
    const { send } = stub(new Response("Unknown Webhook", { status: 404 }))
    await assert.rejects(
      ctxFor(fresh, send).ctx.followup(reply),
      /POST failed with 404: Unknown Webhook/
    )
  })

  await t.test("rejects after expiry without a bot token", async () => {
    const { calls, send } = stub()
    await assert.rejects(ctxFor(old, send).ctx.edit(reply), /Pass \{ token/)
    assert.equal(calls.length, 0)
  })

  await t.test("rejects after expiry when the message is not found", async () => {
    const { send } = stub(Response.json([]))
    await assert.rejects(ctxFor(old, send, "bot").ctx.edit(reply), /not found/)
  })

  await t.test("rejects followup after expiry", async () => {
    const { calls, send } = stub()
    await assert.rejects(ctxFor(old, send, "bot").ctx.followup(reply), /follow-up/)
    assert.equal(calls.length, 0)
  })
})

await test("hono", async (t) => {
  const pair = await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"])
  function hex(bytes: ArrayBuffer) {
    return Buffer.from(bytes).toString("hex")
  }
  const publicKey = hex(await crypto.subtle.exportKey("raw", pair.publicKey))
  const body = JSON.stringify({ type: 1 })
  const timestamp = String(Math.floor(Date.now() / 1000))
  const signature = hex(
    await crypto.subtle.sign("Ed25519", pair.privateKey, new TextEncoder().encode(timestamp + body))
  )
  const signed = { "X-Signature-Ed25519": signature, "X-Signature-Timestamp": timestamp }
  function send(app: Hono, headers: Record<string, string>, payload = body) {
    return app.request("/", { method: "POST", headers, body: payload })
  }
  const bot = new StatelessBot([ping])

  await t.test("answers a signed Ping with Pong", async () => {
    const res = await send(new Hono().post("/", handler(bot, { publicKey })), signed)
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { type: 1 })
  })

  await t.test("rejects unsigned and tampered requests with 401", async () => {
    const app = new Hono().post("/", handler(bot, { publicKey }))
    const res = await send(app, {})
    assert.equal(res.status, 401)
    assert.equal(await res.text(), "invalid request signature")
    assert.equal((await send(app, signed, JSON.stringify({ type: 2 }))).status, 401)
  })

  await t.test("throws HTTPException 401 to onError on both paths", async () => {
    async function caught(app: Hono) {
      const seen: unknown[] = []
      app.onError((err, c) => {
        seen.push(err)
        return c.text("caught", 500)
      })
      await send(app, {})
      assert.equal(seen.length, 1)
      const [err] = seen
      assert.ok(err instanceof HTTPException)
      assert.equal(err.status, 401)
    }
    await caught(new Hono().post("/", verifyKeyMiddleware(publicKey), handler(bot)))
    await caught(new Hono().post("/", handler(bot, { publicKey })))
  })

  await t.test("does not process a request with handler(bot) alone", async () => {
    const app = new Hono().post("/", handler(bot))
    // An onError that passes HTTPExceptions through, as the README asks
    app.onError((err, c) =>
      err instanceof HTTPException ? err.getResponse() : c.text(err.message, 500)
    )
    const res = await send(app, signed)
    assert.equal(res.status, 500)
    assert.match(await res.text(), /verifyKeyMiddleware/)
  })

  await t.test("processes a request with verifyKeyMiddleware + handler(bot)", async () => {
    const app = new Hono().post("/", verifyKeyMiddleware(publicKey), handler(bot))
    assert.deepEqual(await (await send(app, signed)).json(), { type: 1 })
    assert.equal((await send(app, {})).status, 401)
  })

  await t.test("throws at creation when publicKey is undefined", () => {
    assert.throws(() => handler(bot, { publicKey: undefined }), /publicKey/)
    assert.throws(() => verifyKeyMiddleware(undefined), /publicKey/)
  })
})
