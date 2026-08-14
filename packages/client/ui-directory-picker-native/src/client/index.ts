/**
 * Native directory-flow renderer provider. Its renderless flow answers each
 * `open` by driving `host.pickDirectory` and reports a picked path,
 * cancellation, or failure through the owner conversation. The adaptive
 * directory-flow service selects this provider only for local pages.
 */
import type { ClientContext } from '@deepseek-ai/dsh-client-runtime/client'
import { createElement } from 'react'
import type {} from '@deepseek-ai/dsh-client-ui-directory-picker/client'
import type { NativeFlowInjected } from './flow.ts'
import { NativeDirectoryFlow } from './flow.ts'


/** Required services: adaptive flow registry and wire-facing workspace service. */
export const inject = ['directoryFlows', 'workspaces']

/**
 * Client plugin body: contribute the native renderer to the adaptive flow registry.
 * @param ctx - client root context.
 */
export function apply(ctx: ClientContext): void {
  const injected: NativeFlowInjected = { pick: () => ctx.workspaces.pickDirectory() }
  ctx.effect(() => ctx.directoryFlows.register('native', props =>
    createElement(NativeDirectoryFlow, { ...props, ...injected })), 'directory-picker-native: client renderer')
}
