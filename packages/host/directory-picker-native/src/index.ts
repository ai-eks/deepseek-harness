/**
 * Native backend of the directory-picker seam: registers `ctx.directoryPicker`
 * with the `native` capability, opening one native OS chooser on the host
 * display per pick (macOS `osascript`, Linux Zenity with a KDialog fallback;
 * Windows opens the modern `IFileOpenDialog` in a spawned child process — a
 * koffi-driven COM conversation on the child's main thread). Only viable when
 * the operator sits at the host's screen; remote pages use the browse
 * provider instead.
 * @module @deepseek-ai/dsh-host-directory-picker-native
 */

import type { Context } from '@deepseek-ai/cordis'
import type { DirectoryPickerNativeCapability } from '@deepseek-ai/dsh-host-directory-picker'
import { pickNativeDirectory } from './native-picker.ts'

export type { DirectoryPickerInternals, DirectoryPickerRunner } from './native-picker.ts'
export { pickNativeDirectory } from './native-picker.ts'

/** Required service: the directory-picker capability registry. */
export const inject = ['directoryPicker']

/**
 * Register the stable native capability for this provider fiber.
 * @param ctx - plugin context carrying the directory-picker registry.
 */
export function apply(ctx: Context): void {
  const capability: DirectoryPickerNativeCapability = {
    kind: 'native',
    /* v8 ignore next -- pure forward to pickNativeDirectory (its spec owns behavior); invoking here opens a real chooser. */
    pick: signal => pickNativeDirectory(signal),
  }
  ctx.effect(() => ctx.directoryPicker.register(capability), 'directory-picker-native: capability')
}
