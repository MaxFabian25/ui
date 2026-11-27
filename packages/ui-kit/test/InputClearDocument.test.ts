// @vitest-environment happy-dom
import { Component, Mount, UiSchema } from "@effect/ui"
import { Input, InputWithClear } from "@effect/ui-kit"
import { BrowserHost, Html } from "@effect/ui/html"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import { container, fieldsetDisabled, tick } from "./utils/document.ts"

const Message = UiSchema.TaggedEnum({
  UpdatedName: { value: Schema.String },
  UpdatedTeam: { value: Schema.String }
})

const SetUpClear = Mount.make(
  "SetUpClear",
  {},
  (button: HTMLButtonElement) =>
    Effect.sync(() => {
      button.toggleAttribute("data-mounted", true)
      return Component.noop
    })
)

const Page = Html.component({
  name: "Page",
  props: Schema.Struct({
    state: Schema.Literals([
      "editable",
      "empty",
      "readonly",
      "disabled",
      "fieldset",
      "reject"
    ])
  }),
  model: Schema.Struct({
    name: Schema.String,
    team: Schema.String,
    edits: Schema.Number
  }),
  message: Message
}).make({
  init: ({ props }) => ({
    name: props.state === "empty" ? "" : "Ada",
    team: "Research",
    edits: 0
  }),
  update: {
    UpdatedName: ($, { value }) => ({
      ...$.model,
      name: $.props.state === "reject" ? $.model.name : value,
      edits: $.model.edits + 1
    }),
    UpdatedTeam: ($, { value }) => ({
      ...$.model,
      team: value,
      edits: $.model.edits + 1
    })
  },
  view: (h, model) =>
    h.form(
      h.fieldset.attr("disabled", h.props.state === "fieldset" ? "" : undefined)
        .children(
          InputWithClear({
            input: Input(h, {
              props: {
                value: model.name,
                disabled: h.props.state === "disabled"
              },
              onUpdate: Message.UpdatedName
            }).attrs({
              id: "name",
              "aria-label": "Name",
              readonly: h.props.state === "readonly" ? "" : undefined
            }),
            clear: h.button.attrs({ id: "clear-name", type: "submit" })
              .onMount(SetUpClear())
              .children("Clear name")
          })
        ),
      InputWithClear({
        input: Input(h, {
          props: { value: model.team },
          onUpdate: Message.UpdatedTeam
        }).attrs({ id: "team", type: "search", "aria-label": "Team" }),
        clear: h.button.attr("id", "clear-team").children("Clear team")
      })
    )
})

describe("InputWithClear in a document", { concurrent: false }, () => {
  it.effect("typing and clearing update the same field, and clearing moves focus without submitting", () =>
    Effect.gen(function*() {
      const app = yield* container
      const root = yield* BrowserHost.mountEffect(Page, { state: "empty" }, app)
      yield* tick
      const name = app.querySelector<HTMLInputElement>("#name")!
      const team = app.querySelector<HTMLInputElement>("#team")!
      const clearName = app.querySelector<HTMLButtonElement>("#clear-name")!
      const clearTeam = app.querySelector<HTMLButtonElement>("#clear-team")!
      let submits = 0
      app.querySelector("form")!.addEventListener("submit", (event) => {
        event.preventDefault()
        submits++
      })

      assert.isTrue(clearName.hasAttribute("data-mounted"))
      assert.isTrue(clearName.disabled)
      name.focus()
      name.value = "Grace"
      name.dispatchEvent(new Event("input", { bubbles: true }))
      yield* tick
      assert.deepStrictEqual(root.model(), {
        name: "Grace",
        team: "Research",
        edits: 1
      })
      assert.isFalse(clearName.disabled)

      clearName.focus()
      clearName.click()
      yield* tick
      assert.deepStrictEqual(root.model(), {
        name: "",
        team: "Research",
        edits: 2
      })
      assert.strictEqual(document.activeElement, name)
      assert.isTrue(clearName.disabled)
      assert.strictEqual(clearName.textContent, "Clear name")
      assert.strictEqual(clearName.type, "button")

      clearTeam.click()
      yield* tick
      assert.deepStrictEqual(root.model(), { name: "", team: "", edits: 3 })
      assert.strictEqual(document.activeElement, team)
      assert.isTrue(clearTeam.disabled)
      assert.strictEqual(submits, 0)
    }))

  for (const state of ["empty", "readonly", "disabled", "fieldset"] as const) {
    it.effect(`does not offer or send a clear for an ${state} input`, () =>
      Effect.gen(function*() {
        const app = yield* container
        yield* fieldsetDisabled
        const root = yield* BrowserHost.mountEffect(Page, { state }, app)
        yield* tick
        const name = app.querySelector("input")!
        const clearName = app.querySelector("button")!
        const initial = name.value
        assert.isTrue(clearName.matches(":disabled"))

        clearName.dispatchEvent(new MouseEvent("click", { bubbles: true }))
        yield* tick
        assert.strictEqual(root.model()?.edits, 0)
        assert.strictEqual(name.value, initial)

        if (state !== "empty") {
          root.setProps({ state: "editable" })
          yield* tick
          assert.isFalse(clearName.matches(":disabled"))
          clearName.click()
          yield* tick
          assert.strictEqual(root.model()?.name, "")
          assert.strictEqual(root.model()?.edits, 1)
        }
      }))
  }

  it.effect("keeps the controlled value when the application declines the clear", () =>
    Effect.gen(function*() {
      const app = yield* container
      const root = yield* BrowserHost.mountEffect(
        Page,
        { state: "reject" },
        app
      )
      yield* tick
      const name = app.querySelector("input")!
      const clearName = app.querySelector("button")!
      clearName.click()
      yield* tick
      assert.strictEqual(name.value, "Ada")
      assert.strictEqual(root.model()?.edits, 1)
      assert.strictEqual(document.activeElement, name)
      assert.isFalse(clearName.disabled)
    }))
})
