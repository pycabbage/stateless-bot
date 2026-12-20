import assert from "node:assert/strict"
import { test } from "node:test"
import {
  ButtonStyle,
  ChannelType,
  ComponentType,
  MenuActionItemStyle,
  MessageFlags,
  SeparatorSpacingSize,
  ThumbnailSize,
} from "discord-api-types/v10"
import type { JSX } from "stateless-bot/jsx-runtime"

function part(el: JSX.Element, api: object) {
  return { el, api }
}
const media = { url: "https://example.com/a.png" }

const textDisplay = part(<text-display>Count: {0}</text-display>, {
  type: ComponentType.TextDisplay,
  content: "Count: 0",
})
const button = part(<button style={ButtonStyle.Primary} label="B" actionSetId="b" />, {
  type: ComponentType.Button,
  style: ButtonStyle.Primary,
  label: "B",
  custom_id: "b",
})
const stringSelect = part(
  <string-select actionSetId="s" placeholder="pick" options={[{ label: "A", value: "a" }]} />,
  {
    type: ComponentType.StringSelect,
    custom_id: "s",
    placeholder: "pick",
    options: [{ label: "A", value: "a" }],
  }
)
const userSelect = part(<user-select actionSetId="u" max_values={2} />, {
  type: ComponentType.UserSelect,
  custom_id: "u",
  max_values: 2,
})
const roleSelect = part(<role-select actionSetId="r" />, {
  type: ComponentType.RoleSelect,
  custom_id: "r",
})
const mentionableSelect = part(<mentionable-select actionSetId="m" />, {
  type: ComponentType.MentionableSelect,
  custom_id: "m",
})
const channelSelect = part(
  <channel-select actionSetId="c" channel_types={[ChannelType.GuildText]} />,
  { type: ComponentType.ChannelSelect, custom_id: "c", channel_types: [ChannelType.GuildText] }
)
const hidden = Date.now() < 0
const actionRow = part(
  <action-row>
    {button.el}
    {hidden && button.el}
  </action-row>,
  { type: ComponentType.ActionRow, components: [button.api] }
)
const thumbnail = part(<thumbnail media={media} size={ThumbnailSize.Large} />, {
  type: ComponentType.Thumbnail,
  media,
  size: ThumbnailSize.Large,
})
const sectionWithThumbnail = part(
  <section accessory={thumbnail.el}>
    {textDisplay.el}
    <text-display>second</text-display>
  </section>,
  {
    type: ComponentType.Section,
    accessory: thumbnail.api,
    components: [textDisplay.api, { type: ComponentType.TextDisplay, content: "second" }],
  }
)
const sectionWithButton = part(<section accessory={button.el}>{textDisplay.el}</section>, {
  type: ComponentType.Section,
  accessory: button.api,
  components: [textDisplay.api],
})
const mediaGallery = part(<media-gallery items={[{ media, spoiler: true }]} />, {
  type: ComponentType.MediaGallery,
  items: [{ media, spoiler: true }],
})
const file = part(<file file={{ url: "attachment://a.txt" }} />, {
  type: ComponentType.File,
  file: { url: "attachment://a.txt" },
})
const separator = part(<separator divider spacing={SeparatorSpacingSize.Large} />, {
  type: ComponentType.Separator,
  divider: true,
  spacing: SeparatorSpacingSize.Large,
})
const collapsible = part(
  <collapsible items={[{ label: "More", components: [textDisplay.el, separator.el] }]} />,
  {
    type: ComponentType.Collapsible,
    items: [{ label: "More", components: [textDisplay.api, separator.api] }],
  }
)
const menuActionItem = part(
  <menu-action-item label="Delete" style={MenuActionItemStyle.Danger} actionSetId="d" />,
  {
    type: ComponentType.MenuActionItem,
    label: "Delete",
    style: MenuActionItemStyle.Danger,
    custom_id: "d",
  }
)
const menuLink = part(
  <menu-action-item label="Open" style={MenuActionItemStyle.Link} url="https://example.com" />,
  {
    type: ComponentType.MenuActionItem,
    label: "Open",
    style: MenuActionItemStyle.Link,
    url: "https://example.com",
  }
)
const overflowMenu = part(
  <overflow-menu groups={[{ label: "Actions", components: [menuActionItem.el, menuLink.el] }]} />,
  {
    type: ComponentType.OverflowMenu,
    groups: [{ label: "Actions", components: [menuActionItem.api, menuLink.api] }],
  }
)
const container = part(
  <container accent_color={0xff0000}>
    {textDisplay.el}
    {actionRow.el}
    {collapsible.el}
  </container>,
  {
    type: ComponentType.Container,
    accent_color: 0xff0000,
    components: [textDisplay.api, actionRow.api, collapsible.api],
  }
)

const all = {
  actionRow,
  button,
  stringSelect,
  userSelect,
  roleSelect,
  mentionableSelect,
  channelSelect,
  sectionWithThumbnail,
  sectionWithButton,
  textDisplay,
  thumbnail,
  mediaGallery,
  file,
  separator,
  container,
  collapsible,
  overflowMenu,
  menuActionItem,
  menuLink,
}

await test("elements", async (t) => {
  await t.test("cover all 17 component types", () => {
    assert.equal(new Set(Object.values(all).map(({ el }) => el.type)).size, 17)
  })

  for (const [name, { el, api }] of Object.entries(all)) {
    await t.test(`${name} renders to the API object`, () => {
      assert.deepEqual(el, api)
    })
  }

  await t.test("a full message holds all of them", () => {
    const selects = [userSelect, roleSelect, mentionableSelect, channelSelect]
    assert.deepEqual(
      <message>
        {container.el}
        {sectionWithThumbnail.el}
        {sectionWithButton.el}
        {mediaGallery.el}
        {file.el}
        {separator.el}
        <action-row>{stringSelect.el}</action-row>
        {selects.map((s) => (
          <action-row>{s.el}</action-row>
        ))}
        <action-row>{overflowMenu.el}</action-row>
      </message>,
      {
        type: 4,
        data: {
          flags: MessageFlags.IsComponentsV2,
          components: [
            container.api,
            sectionWithThumbnail.api,
            sectionWithButton.api,
            mediaGallery.api,
            file.api,
            separator.api,
            { type: ComponentType.ActionRow, components: [stringSelect.api] },
            ...selects.map((s) => ({ type: ComponentType.ActionRow, components: [s.api] })),
            { type: ComponentType.ActionRow, components: [overflowMenu.api] },
          ],
        },
      }
    )
  })
})

await test("nesting violations throw", async (t) => {
  const cases: [string, () => unknown, RegExp][] = [
    [
      "a button in <message>",
      () => <message>{button.el}</message>,
      /<message> cannot contain <button>/,
    ],
    [
      "a text display in an action row",
      () => <action-row>{textDisplay.el}</action-row>,
      /<action-row> cannot contain <text-display>/,
    ],
    [
      "a thumbnail as a section child",
      () => <section accessory={thumbnail.el}>{thumbnail.el}</section>,
      /<section> cannot contain <thumbnail>/,
    ],
    [
      "a text display as accessory",
      () => <section accessory={textDisplay.el}>{textDisplay.el}</section>,
      /<section> cannot contain <text-display>/,
    ],
    [
      "a button in a collapsible item",
      () => <collapsible items={[{ label: "x", components: [button.el] }]} />,
      /<collapsible> cannot contain <button>/,
    ],
    [
      "a <message> in a container",
      () => (
        <container>
          <message />
        </container>
      ),
      /<container> cannot contain <message>/,
    ],
    [
      "an object of an unknown component type",
      () => <container>{JSON.parse('{"type":4}')}</container>,
      /<container> cannot contain \{"type":4\}/,
    ],
  ]
  for (const [name, render, error] of cases) {
    await t.test(name, () => {
      assert.throws(render, error)
    })
  }
})
