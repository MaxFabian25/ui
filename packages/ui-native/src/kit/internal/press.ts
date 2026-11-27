import type * as View from "@effect/ui/View"
import NativeSoundManager from "react-native/Libraries/Components/Sound/NativeSoundManager"
import { mounted } from "../../internal/kinds.ts"
import {
  type Box,
  fire,
  pointOf,
  type Recognizer,
  rectOf,
  slop,
  touch,
  type TouchPayload,
  within
} from "../../internal/touch.ts"
import type { ViewStyle } from "../../Native.ts"
import type { NativeNode, UIManager } from "../../NativeHost.ts"

/**
 * How `Pressable` presses, stored as the options of its `pressIn` handler.
 *
 * @internal
 */
export interface PressOptions extends View.EventOptions {
  readonly pressedStyle?: ViewStyle | undefined
  /** How far a touch may move outside the element and stay pressed. */
  readonly retention?: Box | undefined
  readonly delayLongPress?: number | undefined
  readonly ripple?: boolean | undefined
  readonly sound?: boolean | undefined
}

/**
 * The part of the recognizer `Pan` adds. Each call returns whether a pan
 * owns the touch after it: `see` may take it from `press`, the node
 * pressed, calling `release` first.
 *
 * @internal
 */
export interface PanRecognizer {
  readonly see: (
    target: NativeNode,
    press: NativeNode | undefined,
    payload: TouchPayload,
    start: boolean,
    release: () => void
  ) => boolean
  readonly end: (payload: TouchPayload) => boolean
  /** `undefined` when no pan owns the touch. */
  readonly cancel: (native: boolean) => boolean | undefined
}

// React Native's `Pressability` timings.
const minPress = 130
const longPress = 500
const longPressSlop = 10

const none: PressOptions = {}

let pan: ((ui: UIManager) => PanRecognizer) | undefined

/**
 * Makes every surface recognize presses with `pressIn`, `pressOut` and
 * `longPress`, and pans when `withPan` is given.
 *
 * @internal
 */
export const install = (withPan?: (ui: UIManager) => PanRecognizer) => {
  if (touch.make === make && (withPan === undefined || pan === withPan)) return
  pan ??= withPan
  // A new function, so surfaces made with the last one remake theirs.
  touch.make = make = (ui) => press(ui, pan?.(ui))
  for (const name of names) touch.views.add(name)
}

const names = [
  "pressIn",
  "pressOut",
  "longPress",
  "pan",
  "panStart",
  "panEnd",
  "panCancel"
]

let make: typeof touch.make | undefined

const press = (ui: UIManager, pan: PanRecognizer | undefined): Recognizer => {
  // The one touch's press: its node, options and on-screen rect.
  let owner: NativeNode | undefined
  let options = none
  let rect: readonly [number, number, number, number] | undefined
  let inside = false
  let x0 = 0
  let y0 = 0
  let pressedAt = 0
  let longTimer: ReturnType<typeof setTimeout> | undefined
  let longPressed = false
  // A `pressOut` held back until the press has shown for `minPress`.
  let out: (() => void) | undefined
  let outTimer: ReturnType<typeof setTimeout> | undefined

  const flush = () => {
    clearTimeout(outTimer)
    out?.()
  }

  const activate = (n: NativeNode, x: number, y: number) => {
    flush()
    inside = true
    pressedAt = Date.now()
    const style = options.pressedStyle
    for (const key in style) {
      n.host.show(n, key, style[key as keyof ViewStyle])
    }
    if (options.ripple && n.host.os === "android" && rect !== undefined) {
      n.host.command(n, "hotspotUpdate", [x - rect[0], y - rect[1]])
      n.host.command(n, "setPressed", [true])
    }
    fire(n, "pressIn", { x, y })
    // After the render a message schedules, which commits the style too.
    if (style !== undefined) queueMicrotask(n.host.commit)
  }

  // Taking the touch away unpresses at once.
  const deactivate = (n: NativeNode, x: number, y: number, now = false) => {
    inside = false
    const { pressedStyle, ripple } = options
    const run = () => {
      out = undefined
      if (mounted(n)) {
        for (const key in pressedStyle) n.host.show(n, key, undefined)
        if (ripple && n.host.os === "android") {
          n.host.command(n, "setPressed", [false])
        }
      }
      fire(n, "pressOut", { x, y })
      if (pressedStyle !== undefined) queueMicrotask(n.host.commit)
    }
    const wait = minPress - (Date.now() - pressedAt)
    if (wait > 0 && !now) {
      out = run
      outTimer = setTimeout(run, wait)
    } else run()
  }

  const release = () => {
    const n = owner
    owner = undefined
    clearTimeout(longTimer)
    if (n !== undefined && inside) deactivate(n, x0, y0, true)
  }

  return {
    start(target, payload) {
      flush()
      let n: NativeNode | undefined = target
      while (
        n !== undefined && n.events?.handlers.press === undefined &&
        n.events?.handlers.pressIn === undefined
      ) n = n.parent
      if (pan?.see(target, n, payload, true, () => {}) || n === undefined) {
        return
      }
      const { x, y } = pointOf(payload)
      owner = n
      options = (n.events!.options.pressIn as PressOptions | undefined) ?? none
      rect = rectOf(ui, n)
      longPressed = false
      x0 = x
      y0 = y
      activate(n, x, y)
      if (n.events!.handlers.longPress !== undefined) {
        longTimer = setTimeout(() => {
          if (owner === n && inside) {
            longPressed = true
            fire(n, "longPress", { x, y })
          }
        }, options.delayLongPress ?? longPress)
      }
    },
    move(target, payload) {
      if (pan?.see(target, owner, payload, false, release)) return
      const n = owner
      if (n === undefined) return
      const { x, y } = pointOf(payload)
      if (Math.hypot(x - x0, y - y0) > longPressSlop) clearTimeout(longTimer)
      const isIn = rect === undefined ||
        within(rect, x, y, options.retention ?? slop)
      if (isIn && !inside) activate(n, x, y)
      else if (!isIn && inside) deactivate(n, x, y)
      else if (inside && options.ripple && n.host.os === "android") {
        n.host.command(n, "hotspotUpdate", [x - rect![0], y - rect![1]])
      }
    },
    end(target, payload) {
      if (pan?.end(payload)) return
      const n = owner
      owner = undefined
      clearTimeout(longTimer)
      if (n === undefined || !inside) return
      const { x, y } = pointOf(payload)
      let p: NativeNode | undefined = target
      while (p !== undefined && p !== n) p = p.parent
      deactivate(n, x, y)
      if (
        p !== undefined &&
        !(longPressed && n.events?.handlers.longPress !== undefined)
      ) {
        if (options.sound && n.host.os === "android") {
          NativeSoundManager?.playTouchSound()
        }
        fire(n, "press", { x, y })
      }
    },
    cancel(native) {
      const kept = pan?.cancel(native)
      if (kept !== undefined) return kept
      release()
      return true
    }
  }
}
