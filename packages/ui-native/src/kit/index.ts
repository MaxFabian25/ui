/**
 * React Native controls and APIs beyond the core vocabulary.
 *
 * Components are exported by name (`import { KeyboardAvoidingView } from "@effect/ui-native/kit"`,
 * called as `KeyboardAvoidingView(h, { ... })`) and re-exported from their own subpath
 * (`@effect/ui-native/kit/KeyboardAvoidingView`). Non-component modules are exported as
 * namespaces (e.g. `Keyboard.dismiss`).
 *
 * @stability experimental
 * @since 0.1.0
 */

// Hand-written barrel: `pnpm codegen` exports modules as namespaces, which
// aren't callable. Add components with `export *` and non-component modules
// with `export * as`, in alphabetical order.

/**
 * @stability experimental
 * @since 0.1.0
 */
export * as AccessibilityInfo from "./AccessibilityInfo.ts"

/**
 * @stability experimental
 * @since 0.1.0
 */
export * as Alert from "./Alert.ts"

/**
 * @stability experimental
 * @since 0.1.0
 */
export * as AppState from "./AppState.ts"

/**
 * @stability experimental
 * @since 0.1.0
 */
export * as Appearance from "./Appearance.ts"

/**
 * @stability experimental
 * @since 0.1.0
 */
export * as BackHandler from "./BackHandler.ts"

/**
 * @stability experimental
 * @since 0.1.0
 */
export * as Css from "./Css.ts"

/**
 * @stability experimental
 * @since 0.1.0
 */
export * as Dimensions from "./Dimensions.ts"

/**
 * @stability experimental
 * @since 0.1.0
 */
export * as I18nManager from "./I18nManager.ts"

/**
 * @stability experimental
 * @since 0.1.0
 */
export * as Keyboard from "./Keyboard.ts"

/**
 * @stability experimental
 * @since 0.1.0
 */
export * from "./KeyboardAvoidingView.ts"

/**
 * @stability experimental
 * @since 0.1.0
 */
export * as Linking from "./Linking.ts"

/**
 * @stability experimental
 * @since 0.1.0
 */
export * as PermissionsAndroid from "./PermissionsAndroid.ts"

/**
 * @stability experimental
 * @since 0.1.0
 */
export * as PlatformColor from "./PlatformColor.ts"

/**
 * @stability experimental
 * @since 0.1.0
 */
export * from "./RefreshControl.ts"

/**
 * @stability experimental
 * @since 0.1.0
 */
export * as Share from "./Share.ts"

/**
 * @stability experimental
 * @since 0.1.0
 */
export * as StatusBar from "./StatusBar.ts"

/**
 * @stability experimental
 * @since 0.1.0
 */
export * as Vibration from "./Vibration.ts"
