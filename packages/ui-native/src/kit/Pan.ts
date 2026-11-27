/**
 * A pan gesture: an element that takes a touch once it moves far enough,
 * and follows it until it ends. It is React Native's gesture responder and
 * `PanResponder` in one.
 *
 * `Pan` is a view function. It keeps no state, so it takes no `key`.
 *
 * **Anatomy**
 *
 * `Pan` returns a single builder, `h.view` by default. Pass `element` to
 * use another element, or to stack it with `Pressable`. Chain styles and
 * children on the result.
 *
 * **Taking the touch**
 *
 * One element owns a touch at a time. A `Pan` takes it once the touch has
 * moved `threshold` points, 10 by default, along `axis` when set. With
 * `threshold: 0` and no `axis`, it takes the touch when it starts. If
 * `onStart` is given, it decides: a message takes the touch and
 * `undefined` leaves it, to be asked again on the next move.
 *
 * A `Pan` is asked before the pressables and pans inside it with
 * `capture: true`, and after them otherwise. Once an element owns the
 * touch, only the elements around it are asked, and only while it is
 * `cancelable`. Taking the touch ends the owner's: a `Pressable` gets
 * `onPressOut` and a `Pan` gets `onCancel`, before `onStart`.
 *
 * A scroll view that starts scrolling under a cancelable `Pan` takes the
 * touch, and the `Pan` gets `onCancel`. A native cancel always ends it.
 *
 * With `blockNative`, the default, the owner stops the native views inside
 * it from handling the touch, and on Android stops a scroll view around it
 * from taking it.
 *
 * **Example** (A swipeable row)
 *
 * ```ts
 * import { Pan } from "@effect/ui-native/kit"
 *
 * Pan(h, {
 *   onMove: (g) => Message.Swiped({ dx: g.dx }),
 *   onEnd: (g) => Message.SwipeEnded({ vx: g.vx }),
 *   onCancel: Message.SwipeCancelled(),
 *   props: { axis: "x" }
 * }).children(row)
 * ```
 *
 * Each move is a message and a render, as with `PanResponder` and
 * `setState`.
 *
 * @stability experimental
 * @since 0.1.0
 */
import type * as View from "@effect/ui/View"
import { fire, pointOf, type TouchPayload } from "../internal/touch.ts"
import type * as Native from "../Native.ts"
import type { NativeNode, UIManager } from "../NativeHost.ts"
import { install, type PanRecognizer } from "./internal/press.ts"
import { clash, ignore } from "./internal/view.ts"

/**
 * When the element takes a touch, and what that does.
 *
 * **Details**
 *
 * - `threshold`: points the touch moves before the element takes it, 10 by
 *   default. `0` takes it at the start.
 * - `axis`: the touch must move further along this axis than across it.
 * - `capture`: asked before the pressables and pans inside it.
 * - `cancelable`: whether an element around it or a scroll view can take
 *   the touch from it, `true` by default.
 * - `blockNative`: whether native views stop handling the touch while it
 *   owns it, `true` by default.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface PanProps {
  readonly threshold?: number | undefined
  readonly axis?: "x" | "y" | undefined
  readonly capture?: boolean | undefined
  readonly cancelable?: boolean | undefined
  readonly blockNative?: boolean | undefined
}

/**
 * A gesture, as `PanResponder`'s gesture state, in points from the top
 * left of the screen.
 *
 * **Details**
 *
 * - `x0`, `y0`: where the touch started.
 * - `moveX`, `moveY`: where it is.
 * - `dx`, `dy`: how far it moved since it started.
 * - `vx`, `vy`: its speed at the last move, in points per millisecond.
 * - `numberActiveTouches`: the fingers down.
 *
 * @stability experimental
 * @category events
 * @since 0.1.0
 */
export interface Gesture {
  readonly x0: number
  readonly y0: number
  readonly moveX: number
  readonly moveY: number
  readonly dx: number
  readonly dy: number
  readonly vx: number
  readonly vy: number
  readonly numberActiveTouches: number
}

/**
 * A native builder that `Pan` accepts as `element` and returns.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export type PanElement<Msg> = Native.Element<Msg, any, any, any, any>

/**
 * Makes an element take touches that move. Call it with the caller's `h`,
 * then chain styles and children.
 *
 * **Details**
 *
 * `Pan` writes its handlers in `forward`, when the element is built. A
 * handler of the caller's own for a pan event throws at render.
 *
 * @stability experimental
 * @category components
 * @since 0.1.0
 */
export const Pan = <
  Msg,
  B extends PanElement<Msg> = Native.ViewElement<
    Msg,
    never,
    Native.ViewEvents,
    "view"
  >
>(
  h: {
    readonly view: Native.ViewElement<Msg, never, Native.ViewEvents, "view">
  },
  options: {
    /** The element to make a pan. `h.view` when left out. */
    readonly element?: B | undefined
    readonly props?: PanProps | undefined
    /** Decides whether to take the touch, with a message to take it. */
    readonly onStart?: View.Handler<NoInfer<Msg>, Gesture> | undefined
    readonly onMove?: View.Handler<NoInfer<Msg>, Gesture> | undefined
    /** The last finger lifted. */
    readonly onEnd?: View.Handler<NoInfer<Msg>, Gesture> | undefined
    /** Another element, a scroll view or native took the touch. */
    readonly onCancel?: View.Handler<NoInfer<Msg>, Gesture> | undefined
  }
): B => {
  install(recognizer)
  const element: any = options.element ?? h.view
  return element.forward((node: any) => {
    const handlers = {
      pan: options.onMove ?? ignore,
      panStart: options.onStart,
      panEnd: options.onEnd,
      panCancel: options.onCancel
    }
    clash("Pan", node, handlers)
    let out = node
    for (const name in handlers) {
      const handler = handlers[name as keyof typeof handlers]
      if (handler !== undefined) {
        out = out.on(
          name,
          handler,
          name === "pan" ? options.props ?? {} : undefined
        )
      }
    }
    return out
  })
}

const recognizer = (ui: UIManager): PanRecognizer => {
  let owner: NativeNode | undefined
  let t = 0
  const g = {
    x0: 0,
    y0: 0,
    moveX: 0,
    moveY: 0,
    dx: 0,
    dy: 0,
    vx: 0,
    vy: 0,
    numberActiveTouches: 0
  }
  const props = (n: NativeNode): PanProps =>
    (n.events!.options.pan as PanProps | undefined) ?? {}
  const responder = (n: NativeNode, is: boolean) => {
    if (n.shadow !== undefined) {
      ui.setIsJSResponder(n.shadow, is, props(n).blockNative !== false)
    }
  }
  const end = (event: string) => {
    const n = owner!
    owner = undefined
    responder(n, false)
    fire(n, event, { ...g })
  }
  const ready = (n: NativeNode) => {
    const { axis, threshold = 10 } = props(n)
    const x = Math.abs(g.dx)
    const y = Math.abs(g.dy)
    return axis === "x"
      ? x >= threshold && x > y
      : axis === "y"
      ? y >= threshold && y > x
      : Math.hypot(x, y) >= threshold
  }
  // Asks the pans from `from` out: those with `capture` outermost first,
  // then the others innermost first, up to `stop`.
  const ask = (
    from: NativeNode | undefined,
    stop: NativeNode | undefined,
    release: () => void
  ) => {
    const take = (n: NativeNode) => {
      const claim = () => {
        if (owner !== undefined) end("panCancel")
        else release()
        owner = n
        responder(n, true)
      }
      if (n.events!.handlers.panStart === undefined) claim()
      else fire(n, "panStart", { ...g }, claim)
      return owner === n
    }
    const pans: Array<NativeNode> = []
    for (let n = from; n !== undefined; n = n.parent) {
      if (n.events?.handlers.pan !== undefined) pans.push(n)
    }
    for (let i = pans.length; i-- > 0;) {
      const n = pans[i]!
      if (props(n).capture === true && ready(n) && take(n)) return
    }
    for (let n = from; n !== undefined && n !== stop; n = n.parent) {
      if (
        n.events?.handlers.pan !== undefined && props(n).capture !== true &&
        ready(n) && take(n)
      ) return
    }
  }
  return {
    see(target, press, payload: TouchPayload, start, release) {
      const { x, y, t: now } = pointOf(payload)
      if (start) {
        g.x0 = x
        g.y0 = y
        g.vx = g.vy = 0
      } else if (now > t) {
        g.vx = (x - g.moveX) / (now - t)
        g.vy = (y - g.moveY) / (now - t)
      }
      t = now
      g.moveX = x
      g.moveY = y
      g.dx = x - g.x0
      g.dy = y - g.y0
      g.numberActiveTouches = payload?.touches?.length ?? 0
      if (owner === undefined) {
        if (start) ask(target, press, release)
        else ask(press ?? target, undefined, release)
      } else if (props(owner).cancelable !== false) {
        ask(owner.parent, undefined, release)
      }
      if (owner !== undefined && !start) fire(owner, "pan", { ...g })
      return owner !== undefined
    },
    end() {
      if (owner === undefined) return false
      g.numberActiveTouches = 0
      end("panEnd")
      return true
    },
    cancel(native) {
      if (owner === undefined) return undefined
      if (!native && props(owner).cancelable === false) return false
      end("panCancel")
      return true
    }
  }
}
