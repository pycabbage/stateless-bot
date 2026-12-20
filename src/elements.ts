// The only place elements are listed. Props, JSX types, rendering and nesting checks derive from it.
import { ComponentType } from "discord-api-types/v10"
import type { APIMessageComponent, APIMessageTopLevelComponent } from "discord-api-types/v10"

type Type = APIMessageComponent["type"]

/** Component types held in X, without looking inside those components */
type Held<X> = X extends APIMessageComponent
  ? X["type"]
  : X extends readonly (infer U)[]
    ? Held<U>
    : X extends object
      ? { [K in keyof X]-?: Held<X[K]> }[keyof X]
      : never

/** Fields of A that hold components -> the types they may hold */
export type Slots<A> = {
  [K in keyof A as [Held<A[K]>] extends [never] ? never : K]-?: Held<A[K]>
}

/** What a row has to say about API type A; nothing in it is free to choose */
type Row<A extends APIMessageComponent> = { type: A["type"] } & ("components" extends keyof A
  ? { children: "components" }
  : "content" extends keyof A
    ? { children: "content" }
    : { children?: never }) &
  ({} extends Slots<A>
    ? { accepts?: never }
    : { accepts: { [K in keyof Slots<A>]: readonly Slots<A>[K][] } })

type AnyRow = { [T in Type]: Row<Extract<APIMessageComponent, { type: T }>> }[Type]

const inActionRow = [
  ComponentType.Button,
  ComponentType.OverflowMenu,
  ComponentType.StringSelect,
  ComponentType.UserSelect,
  ComponentType.RoleSelect,
  ComponentType.MentionableSelect,
  ComponentType.ChannelSelect,
] as const
const inCollapsibleItem = [
  ComponentType.ActionRow,
  ComponentType.File,
  ComponentType.MediaGallery,
  ComponentType.Section,
  ComponentType.Separator,
  ComponentType.TextDisplay,
] as const
const inContainer = [...inCollapsibleItem, ComponentType.Collapsible] as const
/** What <message> accepts */
export const topLevel = [
  ...inContainer,
  ComponentType.Container,
] as const satisfies readonly APIMessageTopLevelComponent["type"][]

export const elements = {
  "action-row": {
    type: ComponentType.ActionRow,
    children: "components",
    accepts: { components: inActionRow },
  },
  button: { type: ComponentType.Button },
  "string-select": { type: ComponentType.StringSelect },
  "user-select": { type: ComponentType.UserSelect },
  "role-select": { type: ComponentType.RoleSelect },
  "mentionable-select": { type: ComponentType.MentionableSelect },
  "channel-select": { type: ComponentType.ChannelSelect },
  section: {
    type: ComponentType.Section,
    children: "components",
    accepts: {
      components: [ComponentType.TextDisplay],
      accessory: [ComponentType.Button, ComponentType.OverflowMenu, ComponentType.Thumbnail],
    },
  },
  "text-display": { type: ComponentType.TextDisplay, children: "content" },
  thumbnail: { type: ComponentType.Thumbnail },
  "media-gallery": { type: ComponentType.MediaGallery },
  file: { type: ComponentType.File },
  separator: { type: ComponentType.Separator },
  container: {
    type: ComponentType.Container,
    children: "components",
    accepts: { components: inContainer },
  },
  // This row and the next two are preview (@unstable) in discord-api-types
  collapsible: { type: ComponentType.Collapsible, accepts: { items: inCollapsibleItem } },
  "overflow-menu": {
    type: ComponentType.OverflowMenu,
    accepts: { groups: [ComponentType.MenuActionItem] },
  },
  "menu-action-item": { type: ComponentType.MenuActionItem },
} as const satisfies Record<string, AnyRow>

type Elements = typeof elements
export type Tag = keyof Elements
export type Api<T extends Tag> = Extract<APIMessageComponent, { type: Elements[T]["type"] }>

type Listed<R, K> = R extends { accepts: infer S }
  ? K extends keyof S
    ? S[K] extends readonly (infer U)[]
      ? U
      : never
    : never
  : never

/** Component types without a tag, and types a field may hold that its row does not list */
type Gaps = {
  untagged: Exclude<Type, Elements[Tag]["type"]>
  topLevel: Exclude<APIMessageTopLevelComponent["type"], (typeof topLevel)[number]>
} & {
  [T in Tag]: {
    [K in keyof Slots<Api<T>>]: Exclude<Slots<Api<T>>[K], Listed<Elements[T], K>>
  }[keyof Slots<Api<T>>]
}
type Missing = Gaps[keyof Gaps]

/** Fails to compile, naming the missing ComponentType, when the table has a gap */
export const complete: [Missing] extends [never] ? true : Missing = true
