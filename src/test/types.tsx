// Type-level checks: compiled by `pnpm build`, never run.
import { ComponentType } from "discord-api-types/v10"
import type {
  APIInteractionResponse,
  APIInteractionResponseCallbackData,
  APIInteractionResponseChannelMessageWithSource,
  APIMessageTopLevelComponent,
  RESTPatchAPIChannelMessageJSONBody,
  RESTPatchAPIInteractionOriginalResponseJSONBody,
  RESTPatchAPIWebhookWithTokenMessageJSONBody,
  RESTPostAPIChannelMessageJSONBody,
  RESTPostAPIInteractionFollowupJSONBody,
  RESTPostAPIWebhookWithTokenJSONBody,
} from "discord-api-types/v10"
import {
  ButtonStyle,
  MessageFlags,
  defineAction,
  defineCommand,
  toMessage,
  type ActionContext,
  type CommandContext,
  type MessageData,
  type Reply,
  type Serialized,
} from "stateless-bot"

// An action handler reads a select's values after narrowing on component_type.
export function values(ctx: ActionContext): string[] {
  return ctx.interaction.data.component_type === ComponentType.StringSelect
    ? ctx.interaction.data.values
    : []
}

// A definition can reference its own id inside a JSX attribute.
export const self = defineAction("types.self", () => (
  <message>
    <action-row>
      <button style={ButtonStyle.Primary} actionSetId={self.id} />
    </action-row>
  </message>
))

export function checks(actionCtx: Serialized<ActionContext>) {
  const elements = [
    // @ts-expect-error unknown prop
    <button style={ButtonStyle.Success} actionSetId="a" nope />,
    // @ts-expect-error a Link button has no actionSetId
    <button style={ButtonStyle.Link} actionSetId="a" />,
    // @ts-expect-error bare text is not allowed in a container
    <container>text</container>,
    // @ts-expect-error content is not allowed with IS_COMPONENTS_V2
    <message content="x" />,
    // @ts-expect-error accessory is required
    <section>
      <text-display>a</text-display>
    </section>,
    // @ts-expect-error actionSetId is required
    <string-select options={[{ label: "A", value: "a" }]} />,
    // @ts-expect-error custom_id is renamed to actionSetId
    <user-select custom_id="x" />,
    // @ts-expect-error options need value
    <string-select actionSetId="x" options={[{ label: "A" }]} />,
    // @ts-expect-error bare text is not allowed in a section
    <section accessory={<thumbnail media={{ url: "u" }} />}>text</section>,
    // @ts-expect-error unknown prop
    <separator foo="bar" />,
    // @ts-expect-error media is required
    <thumbnail />,
    // @ts-expect-error collapsible items need label
    <collapsible items={[{ components: [<separator />] }]} />,
    // @ts-expect-error accessory must be an element
    <section accessory="x" />,
  ]

  // @ts-expect-error the handler does not return a reply
  defineCommand("types.forgot", async (ctx) => {
    ctx.defer()
  })

  // @ts-expect-error an action context is not a command context
  const wrong: Serialized<CommandContext> = actionCtx
  return [elements, wrong]
}

export function PingMessage({ message }: { message: string }) {
  return (
    <message flags={MessageFlags.Ephemeral | MessageFlags.SuppressNotifications}>
      <text-display>{message}</text-display>
    </message>
  )
}

export function restChecks() {
  const fromTag: MessageData = toMessage(
    <message>
      <text-display>Hello</text-display>
    </message>
  )
  const fromComponent: MessageData = toMessage(<PingMessage message="hi" />)

  // Required flags and components (non-optional)
  const flags: MessageFlags = fromTag.flags
  const components: APIMessageTopLevelComponent[] = fromComponent.components

  // Assignable to Discord REST JSON bodies without type assertions
  const postChannel: RESTPostAPIChannelMessageJSONBody = fromTag
  const patchChannel: RESTPatchAPIChannelMessageJSONBody = fromTag
  const postWebhook: RESTPostAPIWebhookWithTokenJSONBody = fromComponent
  const patchWebhook: RESTPatchAPIWebhookWithTokenMessageJSONBody = fromComponent
  const postFollowup: RESTPostAPIInteractionFollowupJSONBody = fromComponent
  const patchOriginal: RESTPatchAPIInteractionOriginalResponseJSONBody = fromTag
  const callbackData: APIInteractionResponseCallbackData = fromTag

  // Spread with endpoint-specific fields
  const replyChannel: RESTPostAPIChannelMessageJSONBody = {
    ...fromTag,
    message_reference: { message_id: "123" },
  }
  const namedWebhook: RESTPostAPIWebhookWithTokenJSONBody = {
    ...fromComponent,
    username: "stateless-bot",
  }

  // Backwards compatibility with interaction response types
  const response: APIInteractionResponseChannelMessageWithSource = {
    type: 4,
    data: fromTag,
  }
  const interactionResponse: APIInteractionResponse = response
  const handlerReply: Reply = <PingMessage message="ok" />

  // @ts-expect-error content is omitted from MessageData (IS_COMPONENTS_V2)
  const noContent = fromTag.content
  // @ts-expect-error raw JSX is JSX.Element, not MessageData; wrap with toMessage()
  const rawMessage: MessageData = <message />

  return [
    flags,
    components,
    postChannel,
    patchChannel,
    postWebhook,
    patchWebhook,
    postFollowup,
    patchOriginal,
    callbackData,
    replyChannel,
    namedWebhook,
    interactionResponse,
    handlerReply,
    noContent,
    rawMessage,
  ]
}
