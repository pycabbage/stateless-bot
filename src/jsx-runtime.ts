// <message> renders to the API response { type: 4, data } itself
import { InteractionResponseType, MessageFlags } from "discord-api-types/v10"
import type {
  APIInteractionResponseCallbackData,
  APIInteractionResponseChannelMessageWithSource,
  APIMessageComponent,
  APIMessageTopLevelComponent,
  ComponentType,
} from "discord-api-types/v10"
import { elements, topLevel } from "./elements.js"
import type { Api, Slots, Tag } from "./elements.js"

const messageTag = "message"

/** Values produced by `{cond && <x/>}`; dropped when rendering */
type Falsy = false | null | undefined | "" | 0
type Nested<T> = T | Falsy | Nested<T>[]

/** Wherever the API type holds components, the prop takes JSX elements */
type Loose<X> = X extends APIMessageComponent
  ? JSX.Element
  : X extends readonly (infer U)[]
    ? Loose<U>[]
    : X extends object
      ? { [K in keyof X]: Loose<X[K]> }
      : X

/** custom_id is exposed as actionSetId */
type Rename<A> = A extends { custom_id: string }
  ? Omit<A, "custom_id"> & { actionSetId: A["custom_id"] }
  : A

/** API type -> props: drop type, turn the children field into children, keep the rest */
type Props<A, C> = A extends unknown
  ? Rename<{
      [K in keyof A as K extends "type" | C ? never : K]: K extends keyof Slots<A>
        ? Loose<A[K]>
        : A[K]
    }> &
      ([C] extends [keyof A]
        ? { children?: Nested<A[C] extends string ? string | number : JSX.Element> }
        : unknown)
  : never

type ChildrenOf<T extends Tag> = (typeof elements)[T] extends { children: infer C } ? C : undefined
type ComponentProps = { [T in Tag]: Props<Api<T>, ChildrenOf<T>> }
type ComponentApi = { [T in Tag]: Api<T> }

/** Message body rendered from `<message>` (Components V2) */
export interface MessageData extends Omit<
  APIInteractionResponseCallbackData,
  "components" | "content" | "embeds" | "poll" | "flags"
> {
  flags: MessageFlags
  components: APIMessageTopLevelComponent[]
}

/** IS_COMPONENTS_V2 requires content, embeds and poll to be empty (sticker_ids is not in this type) */
interface MessageProps extends Omit<
  APIInteractionResponseCallbackData,
  "components" | "content" | "embeds" | "poll"
> {
  children?: Nested<JSX.Element>
}

export interface MessageResponse extends APIInteractionResponseChannelMessageWithSource {
  data: MessageData
}

export namespace JSX {
  export type Element = ComponentApi[Tag] | MessageResponse
  export type IntrinsicElements = ComponentProps & { [messageTag]: MessageProps }
  export interface ElementChildrenAttribute {
    children: unknown
  }
}

function flat(c: unknown): unknown[] {
  return Array.isArray(c)
    ? c.flatMap((x) => flat(x))
    : c === false || c === null || c === undefined || c === "" || c === 0
      ? []
      : [c]
}

/** Unlike element slots, a text slot renders 0 */
function text(c: unknown): string {
  return Array.isArray(c)
    ? c.map((x) => text(x)).join("")
    : typeof c === "string" || typeof c === "number"
      ? String(c)
      : ""
}

function isObject(value: unknown): value is object {
  return typeof value === "object" && value !== null
}

/** `<tag>` for an element, the JSON otherwise */
function describe(value: unknown): string {
  if (isObject(value) && "data" in value) return `<${messageTag}>`
  if (isObject(value) && "type" in value) {
    const found = Object.entries(elements).find(([, row]) => row.type === value.type)
    if (found) return `<${found[0]}>`
  }
  return JSON.stringify(value)
}

/**
 * JSX.Element is a single type, so placement is checked at runtime.
 * A field holds elements, arrays of them, or plain objects (collapsible items, overflow menu groups)
 * whose fields are searched in turn; inside those, non-objects are data and are skipped.
 */
function check(
  parent: string,
  value: unknown,
  allowed: readonly ComponentType[],
  strict = true
): void {
  if (Array.isArray(value)) {
    for (const v of value) check(parent, v, allowed, strict)
    return
  }
  if (isObject(value) && !("type" in value)) {
    for (const v of Object.values(value)) check(parent, v, allowed, false)
    return
  }
  if (!strict && !isObject(value)) return
  // <message> has data; its type number overlaps component types
  const type = isObject(value) && !("data" in value) && "type" in value ? value.type : undefined
  if (!allowed.some((t) => t === type)) {
    throw new TypeError(`<${parent}> cannot contain ${describe(value)}`)
  }
}

interface AnyProps {
  children?: unknown
  actionSetId?: unknown
  [field: string]: unknown
}

// The overload carries the per-tag types; the body is generic over the table
function render<T extends Tag>(tag: T, props: ComponentProps[T]): ComponentApi[T]
function render(tag: Tag, { children, actionSetId, ...rest }: AnyProps): object {
  const row = elements[tag]
  const out: Record<string, unknown> = { ...rest, type: row.type }
  if (actionSetId !== undefined) out.custom_id = actionSetId
  if ("children" in row) {
    out[row.children] = row.children === "content" ? text(children) : flat(children)
  }
  if ("accepts" in row) {
    for (const [field, allowed] of Object.entries(row.accepts)) check(tag, out[field], allowed)
  }
  return out
}

function message(props: MessageProps): MessageResponse
function message({ children, flags = 0, ...rest }: MessageProps): object {
  const components = flat(children)
  check(messageTag, components, topLevel)
  return {
    type: InteractionResponseType.ChannelMessageWithSource,
    data: { ...rest, flags: flags | MessageFlags.IsComponentsV2, components },
  }
}

type Component<P> = (props: P) => JSX.Element

export function jsx(tag: typeof messageTag, props: MessageProps): JSX.Element
export function jsx<T extends Tag>(tag: T, props: ComponentProps[T]): JSX.Element
export function jsx<P>(tag: Component<P>, props: P): JSX.Element
export function jsx<T extends Tag, P>(
  tag: typeof messageTag | T | Component<P>,
  props: MessageProps & ComponentProps[T] & P
): JSX.Element {
  if (typeof tag === "function") return tag(props)
  if (tag === messageTag) return message(props)
  return render(tag, props)
}
export { jsx as jsxs }
