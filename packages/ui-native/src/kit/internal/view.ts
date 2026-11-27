import type { Insets } from "../../Native.ts"

/**
 * A handler that sends nothing, for an event a module needs bound.
 *
 * @internal
 */
export const ignore = (): undefined => undefined

/**
 * Throws when the caller's element already handles an event `handlers` sets.
 *
 * @internal
 */
export const clash = (
  module: string,
  node: { readonly handlers: Readonly<Record<string, unknown>> },
  handlers: Readonly<Record<string, unknown>>
) => {
  for (const name in handlers) {
    if (handlers[name] !== undefined && node.handlers[name] !== undefined) {
      throw new Error(
        `${module}: the element already handles ${name}, which ${module} would replace. Pass it as an option`
      )
    }
  }
}

/**
 * Normalizes a number to the same inset on each side.
 *
 * @internal
 */
export const insets = (
  slop: number | Insets | undefined
): Insets | undefined =>
  typeof slop === "number"
    ? { top: slop, left: slop, bottom: slop, right: slop }
    : slop
