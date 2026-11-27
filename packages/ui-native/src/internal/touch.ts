import type { NativeNode, UIManager } from "../NativeHost.ts"

/**
 * The touch payload Fabric sends with `topTouch*`.
 *
 * @internal
 */
export interface TouchPayload {
  readonly touches?: ReadonlyArray<Touch> | undefined
  readonly changedTouches?: ReadonlyArray<Touch> | undefined
}

/** @internal */
export interface Touch {
  readonly pageX?: number | undefined
  readonly pageY?: number | undefined
  readonly timestamp?: number | undefined
}

/**
 * Turns one surface's touches into events. One touch is recognized at a
 * time: it starts with the first finger down and ends when the last lifts.
 *
 * @internal
 */
export interface Recognizer {
  /** A touch started on `target`, and no scroll view around it is coasting. */
  readonly start: (target: NativeNode, payload: TouchPayload) => void
  /** A finger moved, went down or lifted, and others are still down. */
  readonly move: (target: NativeNode, payload: TouchPayload) => void
  /** The last finger lifted. */
  readonly end: (target: NativeNode, payload: TouchPayload) => void
  /**
   * Native cancelled the touch, or with `native: false`, a scroll view
   * around it started dragging. Returns `false` to keep the touch, which
   * only a scroll may be refused.
   */
  readonly cancel: (native: boolean) => boolean
}

/**
 * The recognizer every surface uses, replaced by the kit's when a module
 * that needs it is used, and the events whose handlers need a native view
 * instead of an `onX` prop.
 *
 * @internal
 */
export const touch: {
  make: (ui: UIManager) => Recognizer
  readonly views: Set<string>
} = {
  make: (ui) => {
    let pressed: NativeNode | undefined
    return {
      start(n) {
        let p: NativeNode | undefined = n
        while (p !== undefined && p.events?.handlers.press === undefined) {
          p = p.parent
        }
        pressed = p
      },
      move() {},
      end(n, payload) {
        const target = pressed
        pressed = undefined
        if (target === undefined) return
        const { x, y } = pointOf(payload)
        let p: NativeNode | undefined = n
        while (p !== undefined && p !== target) p = p.parent
        const rect = rectOf(ui, target)
        if (
          p !== undefined && (rect === undefined || within(rect, x, y, slop))
        ) {
          fire(target, "press", { x, y })
        }
      },
      cancel: () => {
        pressed = undefined
        return true
      }
    }
  },
  views: new Set(["press"])
}

/**
 * Where the touch is: its first finger still down, else the one that lifted.
 *
 * @internal
 */
export const pointOf = (
  payload: TouchPayload
): { readonly x: number; readonly y: number; readonly t: number } => {
  const touch = payload?.touches?.[0] ?? payload?.changedTouches?.[0]
  return {
    x: touch?.pageX ?? 0,
    y: touch?.pageY ?? 0,
    t: touch?.timestamp ?? Date.now()
  }
}

/**
 * The node's left, top, width and height on screen, transforms included.
 *
 * @internal
 */
export const rectOf = (
  ui: UIManager,
  n: NativeNode
): readonly [number, number, number, number] | undefined =>
  (n.shadow === undefined
    ? undefined
    : ui.getBoundingClientRect(n.shadow, true) ?? undefined) as any

/**
 * Whether `x, y` is inside `rect` grown by `slop` on each side.
 *
 * @internal
 */
export const within = (
  [left, top, width, height]: readonly [number, number, number, number],
  x: number,
  y: number,
  s: Box
): boolean =>
  x >= left - s.left && x <= left + width + s.right &&
  y >= top - s.top && y <= top + height + s.bottom

/**
 * Space on each side, in points.
 *
 * @internal
 */
export interface Box {
  readonly top: number
  readonly left: number
  readonly bottom: number
  readonly right: number
}

/**
 * How far, in points, a touch may move outside the pressed view and still
 * press it, as React Native's `Pressable` allows by default.
 *
 * @internal
 */
export const slop: Box = { top: 20, left: 20, bottom: 20, right: 20 }

/**
 * Runs the node's own handler for `event`, returning whether it sent a
 * message. `onMessage` runs before the message is sent.
 *
 * @internal
 */
export const fire = (
  n: NativeNode,
  event: string,
  payload: unknown,
  onMessage?: (() => void) | undefined
): boolean => {
  const handler = n.events?.handlers[event]
  return handler !== undefined &&
    n.events!.dispatch(event, handler, payload, onMessage)
}

// When each scroll view stopped coasting, or `Infinity` while it coasts.
const coasting = new WeakMap<NativeNode, number>()

/**
 * Routes one surface's touch and scroll events through `touch.make`'s
 * recognizer, and returns whether the event was a touch.
 *
 * **Details**
 *
 * A touch that starts in a scroll view that is coasting, or stopped within
 * a frame, only stops the scroll, as React Native's `ScrollView` takes it.
 * A scroll view that starts dragging under a touch takes it from the
 * recognizer, which iOS doesn't report as a cancel. Either way nothing
 * else gets the touch until the last finger lifts.
 *
 * @internal
 */
export const router = (ui: UIManager) => {
  let recognizer: Recognizer | undefined
  let made: typeof touch.make | undefined
  let target: NativeNode | undefined
  let taken = false
  return (n: NativeNode, type: string, payload: any): boolean => {
    switch (type) {
      case "topTouchStart": {
        if (target !== undefined) {
          if (!taken) recognizer!.move(n, payload)
          return true
        }
        if (made !== touch.make) recognizer = (made = touch.make)(ui)
        target = n
        const now = Date.now()
        for (let p: NativeNode | undefined = n; p !== undefined; p = p.parent) {
          if (now - coasting.get(p)! < 16) taken = true
        }
        if (!taken) recognizer!.start(n, payload)
        return true
      }
      case "topTouchMove": {
        if (target !== undefined && !taken) recognizer!.move(n, payload)
        return true
      }
      case "topTouchEnd":
      case "topTouchCancel": {
        if (target === undefined) return true
        const cancel = type === "topTouchCancel"
        const done = cancel || !(payload?.touches?.length > 0)
        if (taken) {
          // The scroll view has it.
        } else if (cancel) recognizer!.cancel(true)
        else if (done) recognizer!.end(n, payload)
        else recognizer!.move(n, payload)
        if (done) {
          target = undefined
          taken = false
        }
        return true
      }
      case "topScrollBeginDrag": {
        let p = target
        while (p !== undefined && p !== n) p = p.parent
        if (p !== undefined && !taken) taken = recognizer!.cancel(false)
        return false
      }
      case "topMomentumScrollBegin": {
        coasting.set(n, Infinity)
        return false
      }
      case "topMomentumScrollEnd": {
        coasting.set(n, Date.now())
        return false
      }
    }
    return false
  }
}
