/**
 * A native button that can stay focusable while disabled. An enabled press
 * sends the caller's `onPress` message to its `update` function.
 *
 * `Button` is a view function. The caller owns its command state, so it
 * takes no `key`.
 *
 * **Anatomy**
 *
 * `Button` returns a single `<button>` builder. It uses `h.button` by
 * default. Pass `element` to share the button with another part, such as
 * a tooltip trigger. Chain classes, attributes and children on the result:
 * `Button(h, { onPress }).class("save").children("Save")`.
 *
 * **Data attributes**
 *
 * Present with an empty value or absent:
 *
 * - `data-disabled`
 * - `data-pending`
 *
 * **Keyboard and disabled state**
 *
 * Space and Enter activate the button through the browser's native click
 * behavior. A disabled button sends no press message and normally leaves
 * the tab order.
 *
 * With `focusableWhenDisabled`, a disabled button uses `aria-disabled="true"`
 * instead of the native `disabled` attribute and stays in the tab order.
 * Once mounted, it cancels clicks, including those triggered by the keyboard.
 * An enabled button has neither `aria-disabled` nor `data-disabled`.
 *
 * Set `pending` while the app's command runs. It sets `aria-busy="true"`
 * and `data-pending`. A pending button that would otherwise be enabled
 * stays in the tab order with `aria-disabled="true"`. An explicit
 * `disabled` still follows `focusableWhenDisabled`.
 *
 * After one second, a polite live region announces `pendingAnnouncement`
 * (default: "Loading"). Clearing `pending` or removing the button cancels
 * a scheduled announcement. The app decides when to clear `pending` and
 * how to report success or failure.
 *
 * **Forms and click handlers**
 *
 * `props.type` overrides the builder's `type` attribute and defaults to
 * `"button"`. Sending `onPress` does not cancel an enabled button's
 * native submit or reset action. Once mounted, a pending button cancels
 * both the press and its native action. Before mount, a focusable
 * server-rendered button keeps its native action.
 *
 * With `onPress`, `focusableWhenDisabled: true` or a defined `pending` prop,
 * a caller's `.on("click", ...)` on `element` or chained after `Button(...)`
 * throws at render. A stacked headless part, such as a tooltip trigger,
 * handles the same click on its own layer without clashing.
 *
 * **Example** (A save button that stays focusable while it saves)
 *
 * ```ts import.meta.vitest
 * import { UiSchema } from "@effect/ui"
 * import { Html, HtmlServer } from "@effect/ui/html"
 * import { Button } from "@effect/ui-kit"
 * import { Effect, Schema } from "effect"
 *
 * const EditorMessage = UiSchema.TaggedEnum({ PressedSave: {} })
 *
 * const Editor = Html.component({
 *   name: "Editor",
 *   model: Schema.Struct({ saving: Schema.Boolean }),
 *   message: EditorMessage
 * }).make({
 *   init: () => ({ saving: false }),
 *   update: {
 *     PressedSave: ($) => $.evolve({ saving: true })
 *   },
 *   view: (h, model) =>
 *     Button(h, {
 *       props: { pending: model.saving, pendingAnnouncement: "Saving" },
 *       onPress: EditorMessage.PressedSave()
 *     })
 *       .class("save")
 *       .children(model.saving ? "Saving" : "Save")
 * })
 *
 * // The button keeps the caller's class, and doesn't submit a form.
 * const { html } = await Effect.runPromise(HtmlServer.renderToHtml(Editor, {}))
 * if (!/<button class="save"[^>]* type="button"/.test(html)) throw new Error("the button isn't a styled plain button")
 * ```
 *
 * @stability experimental
 * @since 0.1.0
 */
import * as Html from "@effect/ui/html/Html"
import * as Mount from "@effect/ui/Mount"
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import * as Stream from "effect/Stream"
import { flag, visuallyHidden } from "./internal/attributes.ts"
import { rootOf } from "./internal/dom.ts"

/**
 * Options for the button's disabled and pending states, focus behavior and
 * form action.
 *
 * **Details**
 *
 * - `disabled`: the button sends no press message and has `data-disabled`.
 *   By default it also has the native `disabled` attribute.
 * - `focusableWhenDisabled`: a disabled button stays in the tab order, with
 *   `aria-disabled` in place of the native `disabled`. Once mounted, it
 *   cancels its clicks, so a submit button doesn't submit.
 * - `pending`: work is in progress. The button is busy and cancels its
 *   clicks while mounted, without changing its focusability.
 * - `pendingAnnouncement`: text to announce once if the button stays
 *   pending for one second. Defaults to "Loading".
 * - `type`: the native button type, `"button"` by default, so the button
 *   only submits or resets a form when it says so.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface ButtonProps {
  readonly disabled?: boolean | undefined
  readonly focusableWhenDisabled?: boolean | undefined
  readonly pending?: boolean | undefined
  readonly pendingAnnouncement?: string | undefined
  readonly type?: "button" | "submit" | "reset" | undefined
}

/**
 * A `<button>` builder: what `Button` accepts as `element`, from the
 * caller's `h.button`, and what it returns.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export type ButtonElement<Msg, R = never> = Html.Element<
  Msg,
  R,
  Html.EventsOf<"button">,
  HTMLButtonElement,
  "button"
>

const AnnouncePending = Mount.make(
  "AnnounceButtonPending",
  { args: { text: Schema.String } },
  (anchor: HTMLSpanElement, args, changes) =>
    Effect.scoped(Effect.gen(function*() {
      const status = yield* Effect.acquireRelease(
        Effect.sync(() => {
          const document = anchor.ownerDocument
          const region = document.createElement("span")
          region.setAttribute("role", "status")
          region.setAttribute("aria-live", "polite")
          region.setAttribute("aria-atomic", "true")
          region.setAttribute("style", visuallyHidden)
          const root = rootOf(anchor)
          const parent = anchor.closest("dialog, [aria-modal=\"true\"]") ??
            (root.nodeType === 9 ? document.body : root)
          parent.appendChild(region)
          return region
        }),
        (region) => Effect.sync(() => region.remove())
      )
      let text = args.text
      yield* Effect.raceFirst(
        Effect.sleep("1 second"),
        Stream.runForEach(changes, (next) =>
          Effect.sync(() => {
            text = next.text
          }))
      )
      if (anchor.isConnected) status.textContent = text
      return yield* Effect.never
    }))
)

/**
 * A button that can stay focusable while disabled or pending. Call it with
 * the caller's `h` and the press as `onPress`, then chain the label with
 * `.children(...)`.
 *
 * **Details**
 *
 * `Button` returns the builder it was given, or `h.button`, and writes its
 * own attributes in `forward`, when the element is built. So they win over
 * the caller's, set on `element` or chained after the call: `type`,
 * `disabled`, `aria-disabled` and `data-disabled`, including the ones a
 * state leaves absent. A `disabled` the caller sets is removed unless the
 * `disabled` prop is set. The caller's other attributes, handlers and
 * children, and a part's layer, stay. When `pending` is defined it also
 * owns `aria-busy` and `data-pending`.
 *
 * `Button` sets the click handler for `onPress`, and for a disabled
 * button with `focusableWhenDisabled` or `pending`, whose click it cancels.
 * If any of these options reserve click, a caller's click handler on
 * `element` or chained after the call throws at render: pass the message
 * as `onPress`. Without them, the caller's handler stays, and without
 * one a click reaches an ancestor's.
 *
 * @stability experimental
 * @category components
 * @since 0.1.0
 */
export const Button = <Msg, R = never>(
  h: { readonly button: ButtonElement<Msg> },
  options: {
    /** The caller's `h.button`, to stack a part on it. `h.button` when left out. */
    readonly element?: ButtonElement<Msg, R> | undefined
    readonly props?: ButtonProps | undefined
    /** The message a press sends, with a click, Space or Enter. */
    readonly onPress?: NoInfer<Msg> | undefined
  } = {}
): ButtonElement<Msg, R> => {
  const element: ButtonElement<Msg, R> = options.element ?? h.button
  const { onPress } = options
  const props = options.props ?? {}
  const disabled = props.disabled === true
  const nativeDisabled = disabled && props.focusableWhenDisabled !== true
  const pending = props.pending === true
  const focusableUnavailable = !nativeDisabled && (disabled || pending)
  // The writes wait for the finished button, so they come after whatever
  // the caller chains on it, and the check sees a click handler chained
  // after the call.
  return element.forward((node) => {
    // By the options alone, not by the state: a clash that waited for the
    // button to be disabled would first show in production.
    if (
      (onPress !== undefined || props.focusableWhenDisabled === true ||
        props.pending !== undefined) &&
      node.handlers.click !== undefined
    ) {
      throw new Error(
        "Button: the element already handles click, which Button would replace. Send the message from onPress"
      )
    }
    let button = node
      .attrs({
        type: props.type ?? "button",
        "aria-disabled": focusableUnavailable ? "true" : undefined,
        "data-disabled": flag(disabled)
      })
      .disabled(nativeDisabled)
    if (props.pending !== undefined) {
      button = button.attrs({
        "aria-busy": pending ? "true" : undefined,
        "data-pending": flag(pending)
      })
    }
    if (pending) {
      // Give the announcement its own scope without taking the caller's mount.
      button = button.children(
        new Html.Element<never, never, never, HTMLSpanElement>("span")
          .key("@effect/ui-kit/Button/pending-announcement")
          .attr("hidden", "")
          .onMount(
            AnnouncePending({ text: props.pendingAnnouncement ?? "Loading" })
          )
      )
    }
    return pending || focusableUnavailable
      ? button.on("click", () => undefined, { preventDefault: "always" })
      : !disabled && onPress !== undefined
      ? button.on("click", onPress)
      : button
  })
}
