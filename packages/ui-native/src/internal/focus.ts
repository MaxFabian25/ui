import type { NativeNode } from "../NativeHost.ts"
import { surface } from "./kinds.ts"

/**
 * The view native last reported focused, until it reports it blurred.
 *
 * @internal
 */
export const focus: { node: NativeNode | undefined } = { node: undefined }

/**
 * Blurs the focused view if it's still mounted, which hides the keyboard.
 *
 * @internal
 */
export const blurFocused = (): void => {
  const node = focus.node
  if (node === undefined) return
  let root = node
  while (root.parent !== undefined) root = root.parent
  if (root.kind === surface) node.host.command(node, "blur")
}
