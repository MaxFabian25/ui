// @vitest-environment happy-dom
import { Component, Mount, UiSchema } from "@effect/ui"
import { Button } from "@effect/ui-kit"
import { BrowserHost, Html } from "@effect/ui/html"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import { TestClock } from "effect/testing"
import { container, tick } from "./utils/document.ts"

const Message = UiSchema.TaggedEnum({ Pressed: {} })
const SetUpButton = Mount.make(
  "SetUpButton",
  {},
  (button: HTMLButtonElement) =>
    Effect.sync(() => {
      button.setAttribute("data-mounted", "")
      return Component.noop
    })
)

const Page = Html.component({
  name: "Page",
  props: Schema.Struct({
    type: Schema.Literals(["submit", "reset"]),
    pending: Schema.Boolean,
    pendingAnnouncement: Schema.optional(Schema.String),
    showIcon: Schema.optional(Schema.Boolean),
    hidden: Schema.optional(Schema.Boolean)
  }),
  model: Schema.Number,
  message: Message
}).make({
  init: () => 0,
  update: { Pressed: ($) => $.model + 1 },
  view: (h) =>
    h.form(
      h.props.hidden ? null : Button(h, {
        element: h.button.onMount(SetUpButton()),
        props: h.props,
        onPress: h.props.type === "submit" ? Message.Pressed() : undefined
      }).children(
        "Save",
        h.props.showIcon ? h.span.attr("aria-hidden", "true") : null
      )
    )
})

const status = () => document.querySelector("[role=\"status\"]")

describe("Button in a document", { concurrent: false }, () => {
  for (const type of ["submit", "reset"] as const) {
    it.effect(`keeps focus and suppresses ${type} while pending, then allows a retry`, () =>
      Effect.gen(function*() {
        const app = yield* container
        const root = yield* BrowserHost.mountEffect(Page, {
          type,
          pending: false
        }, app)
        yield* tick
        const button = app.querySelector("button")!
        const form = app.querySelector("form")!
        let actions = 0
        form.addEventListener(type, (event) => {
          event.preventDefault()
          actions++
        })

        button.focus()
        button.click()
        yield* tick
        const presses = type === "submit" ? 1 : 0
        assert.strictEqual(root.model(), presses)
        assert.strictEqual(actions, 1)

        root.setProps({ type, pending: true })
        yield* tick
        assert.strictEqual(document.activeElement, button)
        assert.isFalse(button.disabled)
        assert.strictEqual(button.getAttribute("aria-busy"), "true")
        assert.strictEqual(button.getAttribute("aria-disabled"), "true")
        assert.isTrue(button.hasAttribute("data-pending"))
        button.click()
        const activation = new MouseEvent("click", {
          bubbles: true,
          cancelable: true,
          detail: 0
        })
        assert.isFalse(button.dispatchEvent(activation))
        yield* tick
        assert.strictEqual(root.model(), presses)
        assert.strictEqual(actions, 1)

        root.setProps({ type, pending: false })
        yield* tick
        assert.strictEqual(document.activeElement, button)
        assert.isNull(button.getAttribute("aria-busy"))
        assert.isNull(button.getAttribute("aria-disabled"))
        assert.isFalse(button.hasAttribute("data-pending"))
        button.click()
        yield* tick
        assert.strictEqual(root.model(), presses * 2)
        assert.strictEqual(actions, 2)
      }))
  }

  it.effect("announces a slow attempt once, using the latest text without changing the button label", () =>
    Effect.gen(function*() {
      const app = yield* container
      const dialog = app.appendChild(document.createElement("dialog"))
      dialog.open = true
      const host = dialog.appendChild(document.createElement("div"))
      const root = yield* BrowserHost.mountEffect(Page, {
        type: "submit",
        pending: true
      }, host)
      yield* tick
      const region = status()!
      const button = host.querySelector("button")!
      assert.strictEqual(region.textContent, "")
      assert.strictEqual(region.getAttribute("aria-live"), "polite")
      assert.strictEqual(region.parentElement, dialog)
      assert.isFalse(button.contains(region))
      assert.isTrue(button.hasAttribute("data-mounted"))

      yield* TestClock.adjust("900 millis")
      assert.strictEqual(region.textContent, "")
      root.setProps({
        type: "submit",
        pending: true,
        showIcon: true,
        pendingAnnouncement: "Saving note"
      })
      yield* tick
      yield* TestClock.adjust("100 millis")
      yield* tick
      assert.strictEqual(status(), region)
      assert.strictEqual(region.textContent, "Saving note")
      assert.strictEqual(button.textContent, "Save")

      root.setProps({
        type: "submit",
        pending: true,
        pendingAnnouncement: "Still saving"
      })
      yield* tick
      yield* TestClock.adjust("2 seconds")
      assert.strictEqual(status(), region)
      assert.strictEqual(region.textContent, "Saving note")

      root.setProps({ type: "submit", pending: false })
      yield* tick
      assert.isNull(status())
    }))

  it.effect("cancels fast and unmounted attempts and restarts the delay on a new attempt", () =>
    Effect.gen(function*() {
      const app = yield* container
      const root = yield* BrowserHost.mountEffect(Page, {
        type: "submit",
        pending: false
      }, app)
      yield* tick
      assert.isNull(status())

      root.setProps({ type: "submit", pending: true })
      yield* tick
      const fast = status()!
      yield* TestClock.adjust("900 millis")
      root.setProps({ type: "submit", pending: false })
      yield* tick
      assert.isNull(status())

      root.setProps({ type: "submit", pending: true })
      yield* tick
      const retry = status()!
      yield* TestClock.adjust("100 millis")
      assert.strictEqual(fast.textContent, "")
      assert.strictEqual(retry.textContent, "")
      yield* TestClock.adjust("900 millis")
      yield* tick
      assert.strictEqual(retry.textContent, "Loading")

      root.setProps({ type: "submit", pending: false })
      yield* tick
      root.setProps({ type: "submit", pending: true })
      yield* tick
      const removed = status()!
      root.setProps({ type: "submit", pending: true, hidden: true })
      yield* tick
      yield* TestClock.adjust("2 seconds")
      assert.isNull(status())
      assert.strictEqual(removed.textContent, "")
    }))
})
