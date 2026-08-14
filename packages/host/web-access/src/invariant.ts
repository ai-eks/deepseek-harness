/** Package-owned invariant companion for Web request access. @module @deepseek-ai/dsh-host-web-access/invariant */

import type { Context } from '@deepseek-ai/cordis'
import type { InvariantInstaller } from '@deepseek-ai/dsh-invariants'

const PACKAGE_NAME = '@deepseek-ai/dsh-host-web-access'

/** Cordis companion plugin name. */
export const name = 'host-web-access-invariant'
/** Service required before the companion can reserve package ownership. */
export const inject = ['invariants']

/** No runtime invariant: the webserver guard seat owns the authoritative provider relationship. */
const install: InvariantInstaller = () => {}

/**
 * Register the Web access invariant companion.
 * @param ctx - Cordis context carrying the invariant service.
 * @returns the installed registration's disposer after setup succeeds.
 */
export const apply = (ctx: Context): Promise<() => void> =>
  Promise.resolve(ctx.invariants.register(PACKAGE_NAME, install))
