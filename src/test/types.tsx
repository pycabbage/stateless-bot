// Type-level checks: compiled by `pnpm build`, never run.
import { ComponentType } from "discord-api-types/v10"
import {
  ButtonStyle,
  defineAction,
  defineCommand,
  type ActionContext,
  type CommandContext,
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
