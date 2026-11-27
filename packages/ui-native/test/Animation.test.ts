import { Animation, LayoutAnimation } from "@effect/ui-native/kit"
import * as Native from "@effect/ui-native/Native"
import * as Renderer from "@effect/ui/Renderer"
import * as UiSchema from "@effect/ui/UiSchema"
import { pipe } from "effect/Function"
import * as Schema from "effect/Schema"
import { assert, describe, it, vi } from "vitest"
import * as FakeAnimated from "./utils/FakeAnimated.ts"
import * as FakeFabric from "./utils/FakeFabric.ts"

const native = vi.hoisted(() => ({ animated: undefined as any }))
vi.mock(
  "react-native/Libraries/TurboModule/TurboModuleRegistry",
  () => ({
    get: (name: string) =>
      name === "NativeAnimatedModule" ? native.animated.module : null
  })
)
native.animated = FakeAnimated.make()
const animated: ReturnType<typeof FakeAnimated.make> = native.animated

const touch = (
  fabric: ReturnType<typeof FakeFabric.make>,
  node: FakeFabric.ShadowNode
) => {
  fabric.emit(node, "topTouchStart", {})
  fabric.emit(node, "topTouchEnd", { changedTouches: [{ pageX: 0, pageY: 0 }] })
}

const Sticky = Native.component({
  name: "Sticky",
  model: Schema.Struct({ shown: Schema.Boolean, horizontal: Schema.Boolean }),
  message: UiSchema.TaggedEnum({ Flip: {}, Hide: {} })
}).make({
  init: () => ({ shown: true, horizontal: false }),
  update: {
    Flip: ($) => $.evolve({ horizontal: (h) => !h }),
    Hide: ($) => $.evolve({ shown: () => false })
  },
  view: (h, model) => {
    const list = h.id("list")
    const y = Animation.scroll(list, "y")
    return h.view(
      model.shown && pipe(
        h.view.style({ height: 80 }),
        Animation.style({
          transform: [{
            translateY: Animation.interpolate(y, [0, 80], [0, -80], "clamp")
          }]
        })
      ),
      model.shown &&
        pipe(h.scroll.horizontal(model.horizontal), Animation.source(list))
          .children(
            pipe(
              h.view.style({ height: 400 }),
              Animation.style({
                opacity: Animation.interpolate(y, [0, 200], [1, 0], "clamp")
              })
            )
          ),
      h.view.style({ width: 1 }).on("press", { _tag: "Flip" }),
      h.view.style({ width: 2 }).on("press", { _tag: "Hide" })
    )
  }
})

const Fade = Native.component({
  name: "Fade",
  model: Schema.Struct({ open: Schema.Boolean, ended: Schema.Number }),
  message: UiSchema.TaggedEnum({ Toggled: {}, Ended: {} })
}).make({
  init: () => ({ open: true, ended: 0 }),
  update: {
    Toggled: ($) => $.evolve({ open: (open) => !open }),
    Ended: ($) => $.evolve({ ended: (n) => n + 1 })
  },
  view: (h, model) =>
    h.view(
      pipe(
        h.view.style({ height: 10 })
          .on("press", { _tag: "Toggled" })
          .on("animationEnd", { _tag: "Ended" }),
        Animation.style(
          { opacity: model.open ? 1 : 0 },
          Animation.timing({ duration: 100 }),
          { opacity: 0 }
        )
      ),
      h.text("ended " + model.ended)
    )
})

const List = Native.component({
  name: "List",
  model: Schema.Struct({ rows: Schema.Number, tick: Schema.Number }),
  message: UiSchema.TaggedEnum({ Added: {}, Ticked: {} })
}).make({
  init: () => ({ rows: 1, tick: 0 }),
  update: {
    Added: ($) =>
      $.evolve({ rows: (n) => n + 1 }).viewTransition([LayoutAnimation.spring]),
    // Renders nothing new, so nothing is committed or animated.
    Ticked: ($) =>
      $.evolve({ tick: (n) => n + 1 }).viewTransition([LayoutAnimation.spring])
  },
  view: (h, model) =>
    h.view(
      h.view.style({ width: 1 }).on("press", { _tag: "Added" }),
      h.view.style({ width: 2 }).on("press", { _tag: "Ticked" }),
      Array.from({ length: model.rows }, (_, i) =>
        h.view.key(String(i)).style({ height: 20 }))
    )
})

// Like React Native's, the fake animated module is shared by every surface,
// so tests that count its nodes run one at a time.
describe("Animation", { concurrent: false }, () => {
  it("drives a sticky header from scroll events, across recreated views, until removed", async () => {
    const before = { nodes: animated.nodes(), events: animated.events() }
    const { close, fabric, find, settle } = await FakeFabric.mount((root) =>
      Renderer.mount(Sticky, {}, root)
    )
    const header = () => find((n) => n.props.height === 80)
    const hero = () => find((n) => n.props.height === 400)
    const scroller = () => find((n) => n.viewName.endsWith("ScrollView"))
    // The first frame shows each expression at offset 0.
    assert.deepStrictEqual(header().props.transform, [{ translateY: 0 }])
    assert.strictEqual(header().props.collapsable, false)
    assert.strictEqual(hero().props.opacity, 1)

    animated.scroll(scroller().tag, { y: 40 })
    assert.deepStrictEqual(animated.view(header().tag), {
      transform: [{ translateY: -40 }]
    })
    assert.deepStrictEqual(animated.view(hero().tag), { opacity: 0.8 })

    // A horizontal scroll view on Android is another native view, so it
    // and the hero inside it get new tags.
    const old = { scroller: scroller().tag, hero: hero().tag }
    touch(fabric, find((n) => n.props.width === 1))
    await settle()
    assert.notStrictEqual(scroller().tag, old.scroller)
    assert.notStrictEqual(hero().tag, old.hero)
    assert.strictEqual(animated.view(old.hero), undefined)
    animated.scroll(old.scroller, { y: 200 })
    assert.deepStrictEqual(animated.view(hero().tag), { opacity: 0.8 })
    animated.scroll(scroller().tag, { y: 200 })
    assert.deepStrictEqual(animated.view(header().tag), {
      transform: [{ translateY: -80 }]
    })
    assert.deepStrictEqual(animated.view(hero().tag), { opacity: 0 })

    touch(fabric, find((n) => n.props.width === 2))
    await settle()
    assert.deepStrictEqual(animated.nodes(), before.nodes)
    // The renderer reused the header's node, which keeps no animated style.
    assert.isUndefined(find((n) => n.props.width === 1).props.transform)
    assert.deepStrictEqual(animated.events(), before.events)
    await close()
  })

  it("animates to each target from where the value is, and reports the end", async () => {
    const before = animated.nodes()
    const { close, fabric, find, printed, settle } = await FakeFabric.mount((
      root
    ) => Renderer.mount(Fade, {}, root))
    const panel = () => find((n) => n.props.height === 10)
    // It mounts at `from` and animates in.
    assert.strictEqual(panel().props.opacity, 0)
    assert.strictEqual(animated.running(), 1)

    // A new target interrupts the running animation without ending it.
    touch(fabric, panel())
    await settle()
    touch(fabric, panel())
    await settle()
    assert.strictEqual(animated.running(), 1)
    animated.finish()
    await settle()
    assert.deepStrictEqual(animated.view(panel().tag), { opacity: 1 })
    assert.include(printed(), "ended 1")
    // The end value is committed, so Fabric's shadow tree agrees.
    assert.strictEqual(panel().props.opacity, 1)

    await close()
    assert.strictEqual(animated.nodes(), before)
  })
})

describe("LayoutAnimation", () => {
  it("animates the commit of a step that asks for it and changes the tree", async () => {
    const { fabric, find, settle } = await FakeFabric.mount((root) =>
      Renderer.mount(List, {}, root)
    )
    touch(fabric, find((n) => n.props.width === 1))
    await settle()
    assert.deepStrictEqual(fabric.layouts.at(-1), {
      duration: 700,
      create: { type: "linear", property: "opacity" },
      update: { type: "spring", springDamping: 0.4 },
      delete: { type: "linear", property: "opacity" }
    })
    const commits = fabric.layouts.length
    touch(fabric, find((n) => n.props.width === 2))
    await settle()
    touch(fabric, find((n) => n.props.width === 2))
    await settle()
    assert.strictEqual(fabric.calls.configureNextLayoutAnimation, 1)
    assert.strictEqual(fabric.layouts.length, commits)
  })
})
