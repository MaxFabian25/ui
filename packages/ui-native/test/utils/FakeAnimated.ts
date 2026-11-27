/**
 * A stand-in for React Native's `NativeAnimatedModule` that evaluates the
 * node graph as native does, so tests read what a view shows. It throws
 * where native would fail or leak: a node created twice, an edge or a view
 * connection to a missing node, or a node dropped while still connected.
 */
type Config = Record<string, any>

export const make = () => {
  const nodes = new Map<number, Config & { value?: number }>()
  const parents = new Map<number, Array<number>>()
  const views = new Map<number, number>()
  const events = new Map<string, number>()
  const running = new Map<
    number,
    { node: number; toValue: number; end: (r: { finished: boolean }) => void }
  >()
  let batches = 0
  let open = false
  const need = (tag: number) => {
    const node = nodes.get(tag)
    if (node === undefined) throw new Error("no animated node " + tag)
    return node
  }
  const stop = (id: number) => {
    const animation = running.get(id)
    if (animation === undefined) return
    running.delete(id)
    animation.end({ finished: false })
  }
  const value = (tag: number): number => {
    const node = need(tag)
    switch (node.type) {
      case "value":
        return node.value!
      case "addition":
        return value(node.input[0]) + value(node.input[1])
      case "multiplication":
        return value(node.input[0]) * value(node.input[1])
      case "diffclamp":
        return Math.min(Math.max(value(node.input), node.min), node.max)
      case "interpolation": {
        const x = value(parents.get(tag)![0]!)
        const at = node.inputRange
        const to = node.outputRange
        const last = at.length - 1
        let k = 1
        while (k < last && x > at[k]) k++
        let t = (x - at[k - 1]) / (at[k] - at[k - 1])
        if (node.extrapolateLeft === "clamp") t = Math.max(t, 0)
        if (node.extrapolateRight === "clamp") t = Math.min(t, 1)
        return to[k - 1] + t * (to[k] - to[k - 1])
      }
    }
    throw new Error("not a value node " + tag)
  }
  const style = (tag: number) => {
    const out: Record<string, unknown> = {}
    for (const [key, at] of Object.entries(need(tag).style as object)) {
      out[key] = key === "transform"
        ? need(at).transforms.map((t: Config) => ({
          [t.property]: value(t.nodeTag)
        }))
        : value(at)
    }
    return out
  }
  const module = {
    startOperationBatch() {
      if (open) throw new Error("batch started twice")
      open = true
    },
    finishOperationBatch() {
      if (!open) throw new Error("no batch to finish")
      open = false
      batches++
    },
    createAnimatedNode(tag: number, config: Config) {
      if (nodes.has(tag)) throw new Error("node " + tag + " exists")
      nodes.set(tag, { ...config })
    },
    connectAnimatedNodes(parent: number, child: number) {
      need(parent)
      need(child)
      parents.set(child, [...(parents.get(child) ?? []), parent])
    },
    disconnectAnimatedNodes(parent: number, child: number) {
      const list = parents.get(child) ?? []
      if (!list.includes(parent)) {
        throw new Error("no edge " + parent + "->" + child)
      }
      parents.set(child, list.filter((p) => p !== parent))
    },
    connectAnimatedNodeToView(tag: number, view: number) {
      if (need(tag).type !== "props") throw new Error("not a props node")
      views.set(view, tag)
    },
    disconnectAnimatedNodeFromView(tag: number, view: number) {
      if (views.get(view) !== tag) throw new Error("not connected " + tag)
      views.delete(view)
    },
    dropAnimatedNode(tag: number) {
      need(tag)
      for (const at of views.values()) {
        if (at === tag) throw new Error("dropped connected node " + tag)
      }
      for (const [child, list] of parents) {
        if (list.includes(tag) && nodes.has(child)) {
          throw new Error("dropped node " + tag + " still feeds " + child)
        }
      }
      nodes.delete(tag)
      parents.delete(tag)
    },
    startAnimatingNode(
      id: number,
      tag: number,
      config: Config,
      end: (r: { finished: boolean }) => void
    ) {
      if (need(tag).type !== "value") throw new Error("not a value node")
      running.set(id, { node: tag, toValue: config.toValue, end })
    },
    stopAnimation: stop,
    setAnimatedNodeValue(tag: number, to: number) {
      for (const [id, a] of running) if (a.node === tag) stop(id)
      need(tag).value = to
    },
    addAnimatedEventToView(view: number, event: string, mapping: Config) {
      need(mapping.animatedValueTag)
      const key = view + event + mapping.nativeEventPath.join(".")
      if (events.has(key)) throw new Error("event bound twice " + key)
      events.set(key, mapping.animatedValueTag)
    },
    removeAnimatedEventFromView(view: number, event: string, tag: number) {
      for (const [key, at] of events) {
        if (at === tag && key.startsWith(view + event)) {
          return void events.delete(key)
        }
      }
      throw new Error("no event " + view + event)
    }
  }
  return {
    module,
    /** The animated props the driver shows on view `tag`, if connected. */
    view: (tag: number) => {
      const props = views.get(tag)
      return props === undefined ? undefined : style(need(props).props.style)
    },
    /** Delivers a scroll event from view `tag` to the values bound to it. */
    scroll: (
      tag: number,
      offset: { readonly x?: number; readonly y?: number }
    ) => {
      for (const axis of ["x", "y"] as const) {
        const at = events.get(tag + "onScrollcontentOffset." + axis)
        if (at !== undefined) need(at).value = offset[axis] ?? 0
      }
    },
    /** Runs every animation to its end. */
    finish: () => {
      for (const [id, a] of running) {
        running.delete(id)
        need(a.node).value = a.toValue
        a.end({ finished: true })
      }
    },
    running: () => running.size,
    nodes: () => nodes.size,
    events: () => events.size,
    batches: () => batches
  }
}
