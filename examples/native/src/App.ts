// Every export of this module is a component, so an edit to it swaps in
// place in the dev client and keeps the count, the name and the list.
import { Animation, LayoutAnimation } from "@effect/ui-native/kit"
import * as Native from "@effect/ui-native/Native"
import * as UiSchema from "@effect/ui/UiSchema"
import { pipe } from "effect/Function"
import * as Schema from "effect/Schema"

const Message = UiSchema.TaggedEnum({
  ClickedDecrement: {},
  ClickedIncrement: {},
  ClickedReset: {},
  ChangedName: { value: Schema.String },
  ClickedAdd: {}
})

const button = {
  backgroundColor: "#111827",
  paddingHorizontal: 20,
  paddingVertical: 12,
  borderRadius: 8
} as const

const label = { color: "white", fontSize: 18, textAlign: "center" } as const

const pressable = (
  h: Native.H<typeof Message.Type>,
  message: typeof Message.Type,
  text: string
) =>
  h.view.style(button).on("press", message).children(
    h.text.style(label).children(text)
  )

export const App = Native.component({
  name: "App",
  model: Schema.Struct({
    count: Schema.Number,
    name: Schema.String,
    items: Schema.Array(Schema.String)
  }),
  message: Message
}).make({
  init: () => ({ count: 0, name: "", items: [] }),
  update: {
    ClickedDecrement: ($) => $.evolve({ count: (count) => count - 1 }),
    ClickedIncrement: ($) => $.evolve({ count: (count) => count + 1 }),
    ClickedReset: ($) => $.evolve({ count: 0, name: "" }),
    ChangedName: ($, { value }) => $.evolve({ name: value }),
    // New rows fade in as the list makes room for them.
    ClickedAdd: ($) =>
      $.evolve({
        items: (
          items
        ) => [
          ...items,
          `Item ${items.length + 1}: ${$.model.name || "stranger"}`
        ]
      }).viewTransition([LayoutAnimation.easeInEaseOut])
  },
  view: (h, model) => {
    const list = h.id("list")
    const scrolled = Animation.scroll(list, "y")
    return h.view.style({
      flex: 1,
      paddingTop: 64,
      paddingHorizontal: 24,
      gap: 20,
      backgroundColor: "white"
    }).children(
      h.text.style({
        fontSize: 64,
        fontWeight: "bold",
        color: "#1f2937",
        textAlign: "center"
      }).children(
        String(model.count)
      ),
      h.view.style({ flexDirection: "row", justifyContent: "center", gap: 16 })
        .children(
          pressable(h, Message.ClickedDecrement(), "-"),
          pressable(h, Message.ClickedReset(), "Reset"),
          pressable(h, Message.ClickedIncrement(), "+")
        ),
      h.input.value(model.name).placeholder("Your name").style({
        borderWidth: 1,
        borderColor: "#9ca3af",
        borderRadius: 8,
        padding: 8,
        fontSize: 18
      }).on("input", ({ value }) => Message.ChangedName({ value })),
      h.text.style({ fontSize: 18, color: "#374151" }).children(
        "Hello, ",
        h.text.style({ fontWeight: "bold" }).children(model.name || "stranger")
      ),
      pressable(h, Message.ClickedAdd(), "Add to list"),
      pipe(h.scroll.style({ flex: 1 }), Animation.source(list)).children(
        // A sticky header: it moves down as far as the list scrolls up, on
        // the UI thread, and its rule fades in once the rows pass under it.
        pipe(
          h.view.style({ backgroundColor: "white", zIndex: 1 }),
          Animation.style({ transform: [{ translateY: scrolled }] })
        ).children(
          h.text.style({ fontSize: 14, color: "#6b7280", paddingVertical: 8 })
            .children(`${model.items.length} items`),
          pipe(
            h.view.style({ height: 1, backgroundColor: "#d1d5db" }),
            Animation.style({
              opacity: Animation.interpolate(scrolled, [0, 24], [0, 1], "clamp")
            })
          )
        ),
        ...model.items.map((item) =>
          h.text.key(item).style({
            fontSize: 16,
            paddingVertical: 8,
            color: "#111827"
          }).children(item)
        )
      )
    )
  }
})
