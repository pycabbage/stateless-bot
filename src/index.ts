import { InteractionResponseType, InteractionType, RouteBases, Routes } from "discord-api-types/v10"
import type {
  APIApplicationCommandInteraction,
  APIInteraction,
  APIInteractionResponse,
  APIInteractionResponseDeferredChannelMessageWithSource,
  APIMessageComponentInteraction,
  APIUser,
  RESTGetAPIChannelMessagesResult,
} from "discord-api-types/v10"
import type { JSX, MessageData } from "./jsx-runtime.js"

export { ButtonStyle, MessageFlags } from "discord-api-types/v10"
export type { MessageData } from "./jsx-runtime.js"

export interface StatelessBotOptions {
  /** Bot token. Used only to edit the original response after the interaction token expires. */
  token?: string
  /** Used for requests to Discord instead of the global fetch (for tests or a custom client) */
  fetch?: typeof fetch
}

/** What a handler returns is what Discord receives */
export type Reply = JSX.Element | APIInteractionResponse
type Deferred = APIInteractionResponseDeferredChannelMessageWithSource

/** A plain string that carries the interaction type at the type level only */
export type Serialized<C extends Context<APIInteraction>> = string & {
  readonly "~interaction"?: C["interaction"]
}

export interface Context<I extends APIInteraction> {
  interaction: I
  readonly user: APIUser
  /** Deferred response (type 5); fill it in later with edit() */
  defer(data?: Deferred["data"]): Deferred
  /** Edit the deferred (or first) response */
  edit(root: JSX.Element): Promise<void>
  /** Send an additional message */
  followup(root: JSX.Element): Promise<void>
  /** Contains the interaction token (not the bot token); pass it to restore() */
  serialize(): Serialized<Context<I>>
}

/** Kind -> interaction type. Contexts, definitions and handlers derive from this. */
interface Interactions {
  action: APIMessageComponentInteraction
  command: APIApplicationCommandInteraction
}
type Kind = keyof Interactions
type Handler<K extends Kind> = (ctx: Context<Interactions[K]>) => Reply | Promise<Reply>

export type ActionContext = Context<Interactions["action"]>
export type CommandContext = Context<Interactions["command"]>

export interface Definition<K extends Kind, Id extends string> {
  kind: K
  id: Id
  handler: Handler<K>
}

function define<K extends Kind>(kind: K) {
  return <const Id extends string>(id: Id, handler: Handler<K>): Definition<K, Id> => ({
    kind,
    id,
    handler,
  })
}
export const defineAction = define("action")
export const defineCommand = define("command")

/** fetch resolves on 4xx/5xx; a request Discord rejects must throw */
async function ok(res: Response, method: string): Promise<Response> {
  if (!res.ok)
    throw new Error(`Discord API ${method} failed with ${res.status}: ${await res.text()}`)
  return res
}

/** Extract the Discord API message body from a `<message>` element (for REST clients or `fetch`) */
export function toMessage(root: JSX.Element): MessageData {
  if (!("data" in root)) throw new TypeError("root must be <message>")
  return root.data
}

/** The interaction token is valid for 15 minutes from the interaction's creation (snowflake time) */
function expired(id: string): boolean {
  return Date.now() >= Number((BigInt(id) >> 22n) + 1420070400000n) + 15 * 60 * 1000
}

/** Path of the original response in its channel, looked up with the bot token */
// Not tested against the live API; replace if Discord does not allow this lookup/edit.
async function findOriginalResponse(
  interaction: APIInteraction,
  send: typeof fetch,
  token: string
): Promise<string | undefined> {
  const channelId = interaction.channel?.id
  if (!channelId) return undefined
  const query = `?around=${interaction.id}&limit=100`
  const url = RouteBases.api + Routes.channelMessages(channelId) + query
  const res = await ok(
    await send(url, { method: "GET", headers: { authorization: `Bot ${token}` } }),
    "GET"
  )
  const messages: RESTGetAPIChannelMessagesResult = await res.json()
  const message = messages.find((m) => m.interaction_metadata?.id === interaction.id)
  if (!message) return undefined
  const messageId = message.interaction_metadata?.original_response_message_id ?? message.id
  return Routes.channelMessage(channelId, messageId)
}

function context<I extends APIInteraction>(
  interaction: I,
  options: StatelessBotOptions
): Context<I> {
  // Called from a local, not as options.fetch(), so a native fetch keeps a valid `this`
  const send = options.fetch ?? fetch
  return {
    interaction,
    get user() {
      const user = interaction.member?.user ?? interaction.user
      if (!user) throw new TypeError("interaction has no user")
      return user
    },
    defer: (data) => ({ type: InteractionResponseType.DeferredChannelMessageWithSource, data }),
    edit: async (root) => {
      const body = toMessage(root)
      if (!expired(interaction.id)) {
        const path = Routes.webhookMessage(
          interaction.application_id,
          interaction.token,
          "@original"
        )
        await ok(
          await send(RouteBases.api + path, {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          }),
          "PATCH"
        )
        return
      }
      if (!options.token) {
        throw new Error(
          "Cannot edit the response: the interaction token expired (15 minutes). " +
            "Pass { token: <bot token> } to new StatelessBot(...) or restore(...) to edit it with the bot token " +
            "(ephemeral responses and messages in channels the bot cannot read still cannot be edited)."
        )
      }
      const path = await findOriginalResponse(interaction, send, options.token)
      if (!path) {
        throw new Error(
          "Cannot edit the response: the interaction token expired (15 minutes) and the original response was not found in the channel. " +
            "Ephemeral responses and messages in channels the bot cannot read cannot be edited after expiry."
        )
      }
      await ok(
        await send(RouteBases.api + path, {
          method: "PATCH",
          headers: { "content-type": "application/json", authorization: `Bot ${options.token}` },
          body: JSON.stringify(body),
        }),
        "PATCH"
      )
    },
    followup: async (root) => {
      const body = toMessage(root)
      if (expired(interaction.id)) {
        throw new Error(
          "Cannot send a follow-up: the interaction token expired (15 minutes). Follow-ups must be sent within that time."
        )
      }
      const path = Routes.webhook(interaction.application_id, interaction.token)
      await ok(
        await send(RouteBases.api + path, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
        "POST"
      )
    },
    serialize: () => JSON.stringify(interaction),
  }
}

/** Rebuild a context from serialize() output. Needs neither the bot instance nor (unless editing after expiry) a bot token. */
export function restore<I extends APIInteraction>(
  serialized: Serialized<Context<I>>,
  options: StatelessBotOptions = {}
): Context<I> {
  // Trust boundary: only pass strings produced by serialize() (not validated)
  const interaction: I = JSON.parse(serialized)
  return context(interaction, options)
}

export class StatelessBot {
  readonly #actions = new Map<string, Handler<"action">>()
  readonly #commands = new Map<string, Handler<"command">>()
  readonly #options: StatelessBotOptions

  constructor(
    definitions: readonly { [K in Kind]: Definition<K, string> }[Kind][],
    options: StatelessBotOptions = {}
  ) {
    this.#options = options
    for (const d of definitions) {
      if (d.kind === "action") StatelessBot.#add(this.#actions, d.id, d.handler)
      else StatelessBot.#add(this.#commands, d.id, d.handler)
    }
  }

  static #add<H>(handlers: Map<string, H>, id: string, handler: H): void {
    if (handlers.has(id)) throw new Error(`"${id}" is defined twice`)
    handlers.set(id, handler)
  }

  async #run<K extends Kind>(
    handlers: Map<string, Handler<K>>,
    id: string,
    interaction: Interactions[K]
  ): Promise<Reply> {
    const handler = handlers.get(id)
    if (!handler)
      throw new Error(`"${id}" is not registered. Pass its definition to new StatelessBot(...)`)
    const reply = await handler(context(interaction, this.#options))
    // A response has only type and data, and its type is a response type; a bare component fails here.
    // Limit: a component with no fields besides type, whose number is also a response type, would pass
    // (today only <separator /> renders that way, and 14 is not a response type).
    const keys = Object.keys(reply)
    if (
      !(reply.type in InteractionResponseType) ||
      keys.some((k) => k !== "type" && k !== "data")
    ) {
      throw new TypeError(`"${id}" must return <message> or ctx.defer()`)
    }
    return reply
  }

  async handle(interaction: APIInteraction): Promise<Reply> {
    switch (interaction.type) {
      case InteractionType.Ping:
        return { type: InteractionResponseType.Pong }
      case InteractionType.ApplicationCommand:
        return this.#run(this.#commands, interaction.data.name, interaction)
      case InteractionType.MessageComponent:
        return this.#run(this.#actions, interaction.data.custom_id, interaction)
      default:
        throw new Error(`unsupported interaction type ${interaction.type}`)
    }
  }
}
